package assistant;

import static io.gatling.javaapi.core.CoreDsl.*;
import static io.gatling.javaapi.http.HttpDsl.*;

import io.gatling.javaapi.core.*;
import io.gatling.javaapi.http.*;

/**
 * Load test of POST /api/assistant. The SLOs and the load profile are the contract in CLAUDE.md:
 * never relax them here, fix the application.
 */
public class AssistantSimulation extends Simulation {

  private static final String BASE_URL =
      System.getProperty("baseUrl", "https://gatling-ai-agent-demo.vercel.app");

  private static final String ASK_ASSISTANT = "Ask assistant";

  // Per-request SLOs (checks)
  private static final int MAX_TTFT_MS = 800;
  private static final int MAX_INPUT_TOKENS = 1_500;

  // Global SLOs (assertions)
  private static final int MAX_P95_MS = 3_000;
  private static final double MAX_FAILED_PERCENT = 1.0;

  // Shuffled once, then looped, so every question is asked.
  private final FeederBuilder<String> questions = csv("questions.csv").shuffle().circular();

  private final HttpProtocolBuilder httpProtocol =
      http.baseUrl(BASE_URL).acceptHeader("application/json").contentTypeHeader("application/json");

  // Each user asks one question.
  private final ScenarioBuilder shoppers =
      scenario("Shoppers")
          .feed(questions)
          .exec(
              http(ASK_ASSISTANT)
                  .post("/api/assistant")
                  .body(StringBody("{\"question\": #{question.jsonStringify()}}"))
                  .check(
                      status().is(200),
                      header("x-llm-ttft-ms")
                          .find()
                          .transform(Integer::parseInt)
                          .lte(MAX_TTFT_MS)
                          .name("SLO time to first token (ms)"),
                      jmesPath("usage.input_tokens")
                          .ofInt()
                          .lte(MAX_INPUT_TOKENS)
                          .name("SLO input tokens")));

  {
    setUp(
            shoppers.injectOpen(
                rampUsersPerSec(1).to(5).during(20), constantUsersPerSec(5).during(40)))
        .protocols(httpProtocol)
        .assertions(
            details(ASK_ASSISTANT).responseTime().percentile(95.0).lt(MAX_P95_MS),
            global().failedRequests().percent().lt(MAX_FAILED_PERCENT));
  }
}
