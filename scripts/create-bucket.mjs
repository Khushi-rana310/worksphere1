const endpoint = process.env.S3_ENDPOINT;
const accessKeyId = process.env.S3_ACCESS_KEY;
const secretAccessKey = process.env.S3_SECRET_KEY;
const bucket = process.env.S3_BUCKET;
const region = process.env.S3_REGION || "us-east-1";

let endpointUrl;
try {
  endpointUrl = new URL(endpoint);
} catch {
  endpointUrl = null;
}

const missing = [];
const invalid = [];
if (!endpoint) missing.push("S3_ENDPOINT");
else if (!endpointUrl || !["http:", "https:"].includes(endpointUrl.protocol) || !endpointUrl.hostname) invalid.push("S3_ENDPOINT");
if (!accessKeyId) missing.push("S3_ACCESS_KEY");
if (!secretAccessKey) missing.push("S3_SECRET_KEY");
if (!bucket) missing.push("S3_BUCKET");
else if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) || bucket.includes("..") || bucket.includes(".-") || bucket.includes("-.")) invalid.push("S3_BUCKET");
if (!region.trim()) invalid.push("S3_REGION");

if (missing.length || invalid.length) {
  if (missing.length) console.error(`Missing S3 configuration variables: ${missing.join(", ")}`);
  if (invalid.length) console.error(`Invalid S3 configuration variables: ${invalid.join(", ")}`);
  process.exit(2);
}

let CreateBucketCommand;
let S3Client;
try {
  ({ CreateBucketCommand, S3Client } = await import("@aws-sdk/client-s3"));
} catch (error) {
  if (error?.code === "MODULE_NOT_FOUND") {
    console.error("S3 initialization failed: @aws-sdk/client-s3 could not be resolved inside the image (MODULE_NOT_FOUND)");
  } else {
    console.error(`S3 initialization failed while loading @aws-sdk/client-s3: ${error?.message ?? String(error)}`);
  }
  process.exit(1);
}

const client = new S3Client({
  endpoint,
  forcePathStyle: true,
  region,
  credentials: { accessKeyId, secretAccessKey },
});

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const endpointHost = endpointUrl.hostname;
const sanitize = (message) => String(message)
  .replaceAll(secretAccessKey, "***")
  .replaceAll(accessKeyId, "***");

for (let attempt = 1; attempt <= 30; attempt += 1) {
  try {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
    console.log(`S3 bucket ensured: ${bucket}`);
    process.exit(0);
  } catch (error) {
    const code = error?.Code ?? error?.code ?? error?.name;
    if (code === "BucketAlreadyOwnedByYou") {
      console.log(`S3 bucket already exists: ${bucket}`);
      process.exit(0);
    }

    const status = error?.$metadata?.httpStatusCode ?? "unknown";
    console.error(
      `S3 bucket initialization attempt ${attempt}/30 failed: ` +
      `name=${error?.name ?? "unknown"} code=${code ?? "unknown"} ` +
      `status=${status} message=${sanitize(error?.message ?? String(error))} ` +
      `endpointHost=${endpointHost} bucket=${bucket}`,
    );

    if (attempt === 30) {
      process.exit(1);
    }

    await delay(2000);
  }
}
