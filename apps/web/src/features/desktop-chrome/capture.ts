export function dataUrlToPngFile(dataUrl: string, filename: string): File {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], filename, { type: 'image/png' });
}

export async function captureDesktopScreenshotFile(): Promise<File | null> {
  if (typeof window === 'undefined' || !window.desktopApi) {
    return null;
  }
  const result = await window.desktopApi.captureScreenPng();
  if (!result) {
    return null;
  }
  return dataUrlToPngFile(result.dataUrl, result.name);
}
