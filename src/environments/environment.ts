export const environment = {
  /** Base URL of the backend (json-server for now, real API later). */
  apiBase: 'http://localhost:3000',
  /** Parametro TASA_MAX_REF: tope BCRP referencial (TEA). */
  tasaMaxRef: 1.1413,
  /** Datos de contacto que se muestran en el inicio. Los que dejes vacíos no se muestran. */
  negocio: { ciudad: 'Lima, Perú', direccion: '', telefono: '', whatsapp: '', horario: '' },
};
