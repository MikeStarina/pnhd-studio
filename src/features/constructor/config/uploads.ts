/** Загрузка файлов заявки частями: общее для браузера и сервера (adr/0003). */
export const UPLOAD_ID = /^[0-9a-f]{64}$/;
export const UPLOAD = {
  /** Мельче — сразу в заявке: отдельный запрос дольше самого файла. */
  fileMin: 256 * 1024,
  /** Предел одного файла — как у самого большого поля заявки (файл печати). */
  fileMax: 80 * 1024 * 1024,
  /** Часть: от — на плохой связи, до — на хорошей. При обрыве теряется не больше одной. */
  partMin: 128 * 1024,
  partStart: 512 * 1024,
  partMax: 4 * 1024 * 1024,
} as const;
/** Поле заявки со списком загруженных частями файлов: {поле: UploadedFile}. */
export const UPLOADS_FIELD = 'uploads';
export interface UploadedFile { id: string; name: string; type: string; size: number }
