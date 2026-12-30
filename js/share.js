// Hands a file to the person: on a phone or tablet the Share sheet (Save to Files, Mail, AirDrop …);
// on a computer, or where sharing files isn't supported, a download. From Tippy's js/pdf/share.js.
// Call it straight from the button's click: phones only open the Share sheet in direct response to a tap.

const isTouchDevice = () => window.matchMedia('(pointer: coarse)').matches;

function download(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// -> 'shared' | 'cancelled' | 'downloaded'
export async function shareFile(text, fileName, type, title) {
  const file = new File([text], fileName, { type });
  if (isTouchDevice() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
    }
  }
  download(file, fileName);
  return 'downloaded';
}
