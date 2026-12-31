package assistant;

import static io.gatling.javaapi.core.CoreDsl.*;
import static io.gatling.javaapi.http.HttpDsl.*;

import io.gatling.javaapi.core.*;
import io.gatling.javaapi.http.*;

/** Load test of POST /api/assistant. The limits are the performance SLOs of CLAUDE.md. */
public class AssistantSimulation extends Simulation {

  private static final String BASE_URL =
      System.getProperty("baseUrl", "https://gatling-ai-agent-demo.vercel.app");

  // SLOs on every request
  private static final int MAX_TTFT_MS = 800;
  private static final int MAX_INPUT_TOKENS = 1_500;

  // SLOs on the whole run
  private static final int MAX_P95_MS = 3_000;
  private static final double MAX_FAILED_PERCENT = 1.0;

  private static final String ASK_ASSISTANT = "Ask assistant";

  private final FeederBuilder<String> questions = csv("questions.csv").random();

  private final HttpProtocolBuilder httpProtocol =
      http.baseUrl(BASE_URL).acceptHeader("application/json").contentTypeHeader("application/json");

  private final ScenarioBuilder shopper =
      scenario("Shopper")
          .feed(questions)
          .exec(
              http(ASK_ASSISTANT)
                  .post("/api/assistant")
                  .body(StringBody("{\"question\": #{question.jsonStringify()}}"))
                  .check(
                      status().is(200),
                      header("x-llm-ttft-ms")
                          .transform(Integer::parseInt)
                          .lte(MAX_TTFT_MS)
                          .name("Time to first token"),
                      jsonPath("$.usage.input_tokens")
                          .ofInt()
                          .lte(MAX_INPUT_TOKENS)
                          .name("Input tokens")));

  {
    setUp(
            shopper.injectOpen(
                rampUsersPerSec(1).to(5).during(20), constantUsersPerSec(5).during(40)))
        .protocols(httpProtocol)
        .assertions(
            details(ASK_ASSISTANT).responseTime().percentile(95.0).lt(MAX_P95_MS),
            details(ASK_ASSISTANT).failedRequests().percent().lt(MAX_FAILED_PERCENT));
  }
}
