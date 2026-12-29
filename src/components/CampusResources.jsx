import Icon from "./Icon";

const resources = [
  { title: 'Планы этажей и аудитории', url: 'https://mpunav.ru/', description: 'Политех Навигация — сторонняя карта помещений. Доступность планов зависит от корпуса.' },
  { title: 'Официальное расписание', url: 'https://mospolytech.ru/obuchauschimsya/raspisaniya/', description: 'Сайт университета для проверки изменений.' },
];

export default function CampusResources() {
  return (
    <section className="campus-resources" aria-label="Сервисы для учёбы">
      <h3>Сервисы для учёбы</h3>
      {resources.map((resource) => (
        <a key={resource.url} href={resource.url} target="_blank" rel="noopener noreferrer">
          <strong>{resource.title}<Icon name="external" /></strong><span>{resource.description}</span>
        </a>
      ))}
      <small>Ссылки откроются в новой вкладке.</small>
    </section>
  );
}
