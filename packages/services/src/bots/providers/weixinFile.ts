import { createCipheriv, createHash, randomBytes } from "node:crypto";

const CDN = "https://novac2c.cdn.weixin.qq.com/c2c";
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function responseField(response: unknown, field: string): string {
  if (!response || typeof response !== "object") return "";
  const wrapped = "data" in response ? response.data : response;
  if (!wrapped || typeof wrapped !== "object") return "";
  const value = (wrapped as Record<string, unknown>)[field];
  return typeof value === "string" ? value : "";
}

export async function uploadWeixinFile(
  file: { name: string; data: Uint8Array },
  recipient: string,
  request: (params: Record<string, unknown>) => Promise<unknown>,
) {
  if (file.data.byteLength === 0 || file.data.byteLength > MAX_FILE_BYTES) {
    throw new Error("Weixin reimbursement attachment must be between 1 byte and 10 MiB.");
  }
  const key = randomBytes(16);
  const filekey = randomBytes(16).toString("hex");
  const cipher = createCipheriv("aes-128-ecb", key, null);
  const data = Buffer.concat([cipher.update(file.data), cipher.final()]);
  const result = await request({
    filekey,
    media_type: 3,
    to_user_id: recipient,
    rawsize: file.data.byteLength,
    rawfilemd5: createHash("md5").update(file.data).digest("hex"),
    filesize: data.byteLength,
    no_need_thumb: true,
    aeskey: key.toString("hex"),
  });
  const fullUrl = responseField(result, "upload_full_url");
  const param = responseField(result, "upload_param");
  if (!fullUrl && !param) throw new Error("Weixin did not return a file upload location.");
  const url = new URL(fullUrl || `${CDN}/upload`);
  if (!fullUrl) {
    url.searchParams.set("encrypted_query_param", param);
    url.searchParams.set("filekey", filekey);
  }
  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".weixin.qq.com") ||
    url.username ||
    url.password
  ) throw new Error("Weixin returned an invalid file upload location.");

  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/octet-stream" },
    signal: AbortSignal.timeout(30_000),
    body: data,
  });
  const reference = response.headers.get("x-encrypted-param");
  await response.body?.cancel();
  if (response.status !== 200 || !reference) {
    throw new Error(`Weixin file upload did not complete (HTTP ${response.status}).`);
  }
  return {
    type: 4,
    file_item: {
      file_name: file.name,
      len: String(file.data.byteLength),
      media: {
        encrypt_query_param: reference,
        aes_key: Buffer.from(key.toString("hex")).toString("base64"),
        encrypt_type: 1,
      },
    },
  };
}
