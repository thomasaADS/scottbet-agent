import { issueToken } from "./_lib/guard.js";

export default function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  return response.status(200).json({ token: issueToken() });
}
