import styles from './post-meta.module.css';

const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

/** Дата из админки приходит строкой «ДД.ММ.ГГГГ»; другой формат показываем как есть */
const parseDate = (value: string) => {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value.trim());
  const monthName = match && months[Number(match[2]) - 1];
  if (!match || !monthName) return { label: value, iso: undefined };
  const [, day, month, year] = match;
  return { label: `${Number(day)} ${monthName} ${year}`, iso: `${year}-${month}-${day}` };
};

/** Строка над заголовком статьи: дата, автор и теги — капсом, как подписи шапки */
const PostMeta: React.FC<{ date: string; author?: string; hashtags?: string[] }> = ({ date, author, hashtags = [] }) => {
  const { label, iso } = parseDate(date);
  return (
    <p className={styles.meta}>
      <time dateTime={iso}>{label}</time>
      {author && <span>{author}</span>}
      {hashtags.map((tag, index) => (
        <span key={`${index}-${tag}`}>{tag.replace(/^#/, '').replace(/_/g, ' ')}</span>
      ))}
    </p>
  );
};

export default PostMeta;
