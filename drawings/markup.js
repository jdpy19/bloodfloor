// Use for text and quoted attributes in standalone HTML and SVG only.
// Keep legal Unicode scalar values and remove invisible direction overrides.
const entities={'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
export function escapeMarkup(value) {
  return String(value??'')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufffe\uffff\ud800-\udfff]/gu,' ')
    .replace(/[&<>"']/g,char=>entities[char]);
}
