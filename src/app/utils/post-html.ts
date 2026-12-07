import { typographHtml } from "@/components/site/typograph";

/** Текст поста выводится как HTML: оставляем только разметку редактора админки, чтобы в страницу не попали
 *  скрипты, обработчики событий и ссылки javascript:. Библиотека тяжёлая — грузится по требованию. */
export const preparePostHtml = async (html: string): Promise<string> => {
  const { default: sanitizeHtml } = await import("sanitize-html");
  const clean = sanitizeHtml(html, {
    allowedTags: ["p", "h2", "h3", "h4", "strong", "b", "em", "i", "s", "u", "code", "pre", "blockquote", "ul", "ol", "li", "br", "hr", "a"],
    allowedAttributes: { a: ["href", "target", "rel"] },
    allowedSchemes: ["http", "https", "mailto", "tel"],
  });
  return typographHtml(clean);
};
