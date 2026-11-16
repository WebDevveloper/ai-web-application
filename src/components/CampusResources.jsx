const resources = [
  { title: 'Расписание и онлайн-занятия', url: 'https://mosrasp.ru/', description: 'mosrasp — сторонний студенческий сервис. Выберите группу и проверьте карточку занятия.' },
  { title: 'Планы этажей и аудитории', url: 'https://mpunav.ru/', description: 'Политех Навигация — сторонняя карта помещений. Доступность планов зависит от корпуса.' },
  { title: 'Официальное расписание', url: 'https://mospolytech.ru/obuchauschimsya/raspisaniya/', description: 'Сайт университета для проверки изменений.' },
];

export default function CampusResources() {
  return (
    <section className="campus-resources" aria-label="Сервисы для учёбы">
      <h3>Сервисы для учёбы</h3>
      {resources.map((resource) => (
        <a key={resource.url} href={resource.url} target="_blank" rel="noopener noreferrer">
          <strong>{resource.title} ↗</strong><span>{resource.description}</span>
        </a>
      ))}
      <small>Откроются отдельные сайты. Пароли и ссылки закрытых занятий Навигатор не запрашивает.</small>
    </section>
  );
}
