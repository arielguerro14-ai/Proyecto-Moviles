import express from 'express';
import { createCameraCheckRouter } from './cameraCheckRoute';

const app = express();
app.use(createCameraCheckRouter());

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new RangeError('PORT must be a valid TCP port.');
}

app.listen(port, () => {
  console.log(`Camera analysis API listening on port ${port}.`);
});
