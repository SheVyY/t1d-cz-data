// Browser actions shared by several parts of the page. No DOM access on import, so Node tests can
// load the modules that use them.

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari may still be reading the blob when click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Where the clipboard is missing or refused, the reader gets the text in a prompt to copy by hand.
export function copyOrPrompt(text, promptLabel, onCopied) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(onCopied, () => {
      window.prompt(promptLabel, text);
    });
  } else {
    window.prompt(promptLabel, text);
  }
}
