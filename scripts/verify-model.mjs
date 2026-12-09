import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const modelDirectory = new URL('../public/model/', import.meta.url);
const { file, sha256 } = JSON.parse(readFileSync(new URL('metadata.json', modelDirectory), 'utf8'));

if (!/^[\w.-]+\.onnx$/.test(file)) {
  throw new Error('Model metadata must name an ONNX file in public/model.');
}

const checkpoint = readFileSync(new URL(file, modelDirectory));
const checksum = createHash('sha256').update(checkpoint).digest('hex');
if (checksum !== sha256) {
  throw new Error(`The checksum of ${file} does not match public/model/metadata.json.`);
}

console.log(`Verified ${file}`);
