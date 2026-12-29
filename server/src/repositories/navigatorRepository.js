import { isCloseSurname, roomQuery } from "../services/directorySearch.js";
import { buildingSearchTerms, normalizeSearchText } from "../services/searchVocabulary.js";
import { isIsoDate } from "../utils/dateTime.js";

function searchPattern(text) {
  return `%${text.replace(/[\\%_]/g, "\\$&")}%`;
}

export function validateSearchText(value) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 100) {
    const error = new Error("Введите от 1 до 100 символов для поиска.");
    error.code = "INVALID_INPUT";
    throw error;
  }
  return value.trim();
}

export function createNavigatorRepository(database) {
  async function getStatus() {
    const result = await database.query(
      "SELECT imported_at FROM navigator.import_state WHERE id = true",
    );
    return { enabled: true, importedAt: result.rows[0]?.imported_at || null };
  }

  async function getSource() {
    const status = await getStatus();
    if (!status.importedAt) {
      const error = new Error("Снимок навигатора ещё не импортирован.");
      error.code = "NAVIGATOR_NOT_IMPORTED";
      throw error;
    }
    return {
      id: "navigator-snapshot",
      title: "Данные политех-навигатора",
      url: "https://mospolytech.ru/obuchauschimsya/raspisaniya/",
      type: "snapshot",
      importedAt: status.importedAt,
      updatedAt: null,
    };
  }

  async function getSchedule(groupCode, studyDate) {
    if (!isIsoDate(studyDate)) {
      const error = new Error("Некорректная дата расписания.");
      error.code = "INVALID_INPUT";
      throw error;
    }
    const source = await getSource();
    const weekday = String(new Date(`${studyDate}T12:00:00Z`).getUTCDay() || 7);
    const result = await database.query(
      `SELECT lesson_id, subject_name, lesson_type, start_time, end_time,
              teacher_name, auditory_titles, location, is_session
       FROM navigator.v_full_schedule
       WHERE group_name = $1
         AND ((is_session = false AND weekday_no_or_exam_date = $2)
           OR (is_session = true AND weekday_no_or_exam_date = $3))
         AND (date_from IS NULL OR date_from <= $3::date)
         AND (date_to IS NULL OR date_to >= $3::date)
       ORDER BY pair_number, lesson_id`,
      [groupCode, weekday, studyDate],
    );
    return result.rows.map((lesson) => ({
      id: `navigator-${lesson.lesson_id}`,
      subject: lesson.subject_name || "Предмет не указан",
      lessonType: lesson.lesson_type,
      studyDate,
      startTime: lesson.start_time,
      endTime: lesson.end_time,
      teacherName: lesson.teacher_name,
      building: lesson.location,
      room: lesson.auditory_titles,
      isSession: lesson.is_session,
      source,
    }));
  }

  async function findTeachers(query) {
    const text = normalizeSearchText(validateSearchText(query));
    const source = await getSource();
    const result = await database.query(
      `SELECT teacher_id AS id, full_name AS "fullName", department, position, email, subjects
       FROM navigator.v_teacher_details
       WHERE replace(lower(full_name), 'ё', 'е') LIKE $1 ESCAPE '\\'
       ORDER BY replace(lower(split_part(full_name, ' ', 1)), 'ё', 'е') = $2 DESC,
                full_name, teacher_id LIMIT 5`,
      [searchPattern(text), text],
    );
    if (result.rows.length || !/^[а-я-]{4,40}$/u.test(text)) {
      return result.rows.map(teacher => ({ ...teacher, source }));
    }

    // При одной ошибке хотя бы половина фамилии остаётся без изменений.
    // Берём только идентификаторы и фамилии; детали загрузим для пяти совпадений.
    const half = Math.floor((text.length - 1) / 2);
    const candidates = await database.query(
      `WITH names AS (
         SELECT teacher_id, replace(lower(split_part(full_name, ' ', 1)), 'ё', 'е') AS surname
         FROM navigator.dim_teachers
       )
       SELECT teacher_id, surname FROM names
       WHERE abs(length(surname) - length($1)) <= 1
         AND (surname LIKE $2 OR surname LIKE $3)
       ORDER BY surname, teacher_id`,
      [text, text.slice(0, half) + "%", "%" + text.slice(-half)],
    );
    const ids = candidates.rows.filter(row => isCloseSurname(row.surname, text))
      .slice(0, 5).map(row => row.teacher_id);
    if (!ids.length) return [];
    const similar = await database.query(
      `SELECT teacher_id AS id, full_name AS "fullName", department, position, email, subjects
       FROM navigator.v_teacher_details WHERE teacher_id = ANY($1::int[])
       ORDER BY full_name, teacher_id`, [ids],
    );
    return similar.rows.map(teacher => ({ ...teacher, source, approximate: true }));
  }

  async function findRooms(query) {
    const text = validateSearchText(query);
    const key = roomQuery(text);
    if (!key) return [];
    const source = await getSource();
    const result = await database.query(
      `WITH rooms AS (
         SELECT room_id AS id, room_number AS room, building_name AS building,
                building_code AS "buildingCode", address, transport,
                translate(regexp_replace(lower(room_number), '[[:space:].‐‑–—-]', '', 'g'),
                  'abcehkmoptxyё', 'авсенкмортхуе') AS code,
                replace(lower(building_code), 'ё', 'е') AS prefix
         FROM navigator.v_rooms_navigation
       )
       SELECT id, room, building, "buildingCode", address, transport FROM rooms
       WHERE code LIKE $1 ESCAPE '\\' OR prefix || code = $2
          OR prefix LIKE $1 ESCAPE '\\'
          OR replace(lower(building), 'ё', 'е') LIKE $3 ESCAPE '\\'
       ORDER BY CASE WHEN code = $2 OR prefix || code = $2 THEN 0
                     WHEN code LIKE $1 ESCAPE '\\' THEN 1 ELSE 2 END,
                "buildingCode", room, id LIMIT 5`,
      [searchPattern(key), key, searchPattern(normalizeSearchText(text))],
    );
    if (result.rows.length) return result.rows.map(room => ({ ...room, source }));

    // Снимок расписания содержит не все аудитории. По коду можно
    // подсказать адрес здания, но не расположение кабинета внутри него.
    const prefix = key.match(/^([а-я]{1,3})\d{3,5}[а-я]?$/u)?.[1];
    if (!prefix) return [];
    let buildings = await findLocations([`корпус ${prefix}`]);
    const aliases = buildingSearchTerms(prefix);
    if (!buildings.length && aliases.length) buildings = await findLocations(aliases);
    return buildings.map(({ id, name, address, directions }) => ({
      id, building: name, address, transport: directions, roomMissing: true, source,
    }));
  }

  async function findLocations(terms = [], limit = 6) {
    const hasBuildingNumber = terms.some((term) => /^корпус\s+\d+$/iu.test(term));
    const roomCode = !hasBuildingNumber && terms
      .flatMap((term) => term.split(/\s+/))
      .find((term) => /^[a-zа-яё-]*\d[a-zа-яё0-9-]*$/iu.test(term));
    if (roomCode) {
      let rooms = await findRooms(roomCode);
      const buildingTerms = terms.filter((term) => /семеновск|автозаводск|корчаги|прянишнико|михалковск|павловск/.test(term));
      if (buildingTerms.length) {
        rooms = rooms.filter((room) => buildingTerms.some((term) =>
          `${room.address || ""} ${room.building || ""}`.toLocaleLowerCase("ru-RU").replaceAll("ё", "е").includes(term)));
      }
      return rooms.map((room) => ({
        id: `navigator-room-${room.id}`,
        type: room.roomMissing ? "Корпус" : "Аудитория",
        roomMissing: room.roomMissing,
        room: room.room,
        name: room.building || "Корпус не указан",
        address: room.address,
        directions: room.transport,
        source: room.source,
      }));
    }
    const genericWords = new Set([
      "корпус",
      "аудитория",
      "кабинет",
      "найти",
      "пройти",
      "добраться",
      "в", "на", "до", "адрес", "где", "находится",
    ]);
    const buildingCode =
      terms.find((term) => /^корпус\s+\S+$/iu.test(term))?.split(/\s+/)[1] ||
      null;
    const patterns = terms
      .map((term) => term.toLocaleLowerCase('ru-RU').replaceAll('ё', 'е'))
      .filter((term) => !genericWords.has(term))
      .map(searchPattern);
    const source = await getSource();
    const result = await database.query(
      `SELECT building_id AS id, name, address, transport AS directions
       FROM navigator.dim_buildings
       WHERE ($3::text IS NOT NULL AND (LOWER(building_id) = LOWER($3)
         OR LOWER($3) = ANY(regexp_split_to_array(LOWER(codes_in_room_names), ',\\s*'))))
          OR ($3::text IS NULL AND (cardinality($1::text[]) = 0
            OR REPLACE(LOWER(CONCAT_WS(' ', building_id, name, address)), 'ё', 'е') LIKE ANY($1::text[])))
       ORDER BY name LIMIT $2`,
      [patterns, limit, buildingCode],
    );
    return result.rows.map((building) => ({
      ...building,
      type: "Корпус",
      source,
    }));
  }

  async function getGroups() {
    await getSource();
    const result = await database.query(
      "SELECT group_name AS code, course FROM navigator.dim_groups ORDER BY group_name",
    );
    return result.rows;
  }
  return {
    getStatus,
    getSchedule,
    findTeachers,
    findRooms,
    findLocations,
    getGroups,
  };
}
