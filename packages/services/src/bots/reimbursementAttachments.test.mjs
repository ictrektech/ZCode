import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { confirmsReimbursement, getReimbursementAttachments } from "./reimbursementAttachments.ts";

test("Weixin confirmation accepts only the complete confirmation message", () => {
  assert.equal(confirmsReimbursement(" 确认出单。"), true);
  assert.equal(confirmsReimbursement("Confirm export"), true);
  assert.equal(confirmsReimbursement("发完了"), false);
  assert.equal(confirmsReimbursement("别确认出单"), false);
  assert.equal(confirmsReimbursement("确认出单之后再修改"), false);
});

test("only registered outputs are eligible and oversized files are reported", async (t) => {
  const workspace = await mkdtemp(join(await realpath(tmpdir()), "zcode-reimbursement-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const report = join(workspace, "reimbursements", "example");
  const output = join(report, "out");
  await mkdir(output, { recursive: true });
  await writeFile(join(output, "example.xlsx"), "synthetic workbook");
  await writeFile(join(output, "example.zip"), "synthetic bundle");
  await truncate(join(output, "example.zip"), 10 * 1024 * 1024 + 1);
  await writeFile(join(output, "unlisted.zip"), "synthetic private file");
  await writeFile(join(report, "manifest.json"), JSON.stringify({
    status: "filled",
    exports: [{ path: "out/example.xlsx", zip_path: "out/example.zip" }],
  }));

  const links = ["unlisted.zip", "example.xlsx", "example.zip"]
    .map((file) => `[output](${join(output, file)})`).join("\n");
  assert.deepEqual(await getReimbursementAttachments(links, workspace), {
    files: [{ path: join(output, "example.xlsx"), name: "example.xlsx" }],
    oversized: ["example.zip"],
  });
});
