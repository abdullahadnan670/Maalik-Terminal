export function getApiUrl(path: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!baseUrl) throw new Error("The API URL is not configured");
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}
