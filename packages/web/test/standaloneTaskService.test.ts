import { connectViaWebSocket } from "@zcode/client";
import { afterEach, expect, it, vi } from "vitest";

class TestWebSocket extends EventTarget {
  static readonly OPEN = 1;
  readyState = TestWebSocket.OPEN;
  binaryType = "arraybuffer";

  constructor() {
    super();
    queueMicrotask(() => this.dispatchEvent(new Event("open")));
  }

  send() {}

  close() {}
}

afterEach(() => vi.unstubAllGlobals());

it("routes standalone Web archive through the task service", async () => {
  vi.stubGlobal("WebSocket", TestWebSocket);
  const services = await connectViaWebSocket("ws://localhost");
  expect(services.windowControllerService).toBeUndefined();
  expect(services.zcodeTaskService.archiveTask).toBeTypeOf("function");
});
