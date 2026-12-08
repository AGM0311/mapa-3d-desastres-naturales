/**
 * Formato de números y texto para la interfaz.
 * Se usa Intl para respetar el formato de números en español de México.
 */

const numero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });
const compacto = new Intl.NumberFormat('es-MX', {
  notation: 'compact',
  compactDisplay: 'long',
  maximumFractionDigits: 2,
});

export const fmt = value =>
  value == null || !Number.isFinite(value) ? 'Sin dato' : numero.format(value);

export const usd = value =>
  value == null || !Number.isFinite(value)
    ? 'Sin dato'
    : `${compacto.format(value)} USD`;

const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapa texto antes de insertarlo con innerHTML. */
export const safe = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ESCAPES[char]);
