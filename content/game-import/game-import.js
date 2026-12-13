(() => {
  const EDIT_PATH = /^\/Games\/Edit(?:\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}))?\/?$/i;
  const PLAYER_TABLE = 'table[asp-for="GamePlayers"]';
  const GAME_ID = /^\d+$/u;
  const SEATS = Array.from({ length: 10 }, (_, index) => index + 1);
  const ROLES = new Map([
    ["Мирный", "1"],
    ["Шериф", "2"],
    ["Мафия", "3"],
    ["Дон", "4"],
  ]);
  const WINNERS = new Map([["Мирные", "1"], ["Мафия", "2"]]);
  const PLAYER_NAME = "input.GamePlayers_Player_Name";
  const HOST_NAME = 'input[name="Leading.Name"]';
  const HOST_ID = 'input[type="hidden"][name="LeadingId"]';
  const AUTOCOMPLETE_INPUT = "input.ui-autocomplete-input";
  const TEXT_INPUT = 'input:is(:not([type]), [type="text"], [type="search"])';
  const HIDDEN_INPUT = 'input[type="hidden"]';
  const ENDED = 'input#Ended[type="checkbox"][name="Ended"]';
  const PANEL_ID = "mu-game-import";
  const IMPORT_SETTING = "gameImportEnabled";
  const BEST_MOVE_FIELDS = new Set(["black", "red", "wheel"]);
  const GAME_JSON_TEMPLATE = `{
  "polemicaId": "ID матча — строка из цифр",
  "host": "Ник ведущего — Судья Дредд",
  "hostId": 0,
  "winner": "Мафия",
  "comment": "Первая строка — Игра #ID матча",
  "gameNamePostfix": "Суффикс — Финал",
  "firstShot": 0,
  "shouldFillBestMove": false,
  "bestMove": { "black": [1, 2, 3], "red": [4, 5], "wheel": 6 },
  "players": [
    {
      "seat": 0,
      "nick": "Ник игрока — Игрок",
      "muId": 0,
      "role": "Роль — Мирный",
      "adjustment": 0,
      "fouls": 0
    }
  ]
}`;
  const POLEMICA_MATCH_URL = "https://polemicagame.com/match/";
  const NOTE_HEADING = /^Игра #(\d+)(?: - https:\/\/polemicagame\.com\/match\/\1)?[\t ]*(?=\n|$)/u;
  const NOTE_HEADING_LINE = new RegExp(NOTE_HEADING.source + "(?:\\n|$)", "mu");
  const MESSAGES = {
    heading: () => "Импорт игры из JSON",
    insert: () => "Вставить",
    filled: () => "Форма заполнена · ",
    seatSkipped: () => "Место пропущено",
    hostProfileRequired: (host) => `Ведущий «${host}» — выберите профиль вручную`,
    playerProfileRequired: (nick) => `${nick} — Выбрать профиль вручную`,
    technicalPenalty: (seat, nick, value) =>
      `Проверьте технический штраф (место ${seat}${nick ? `, ${nick}` : ""}) — ${value}`,
    singleGameRequired: () => "Вставьте JSON одной игры",
    invalidJson: () => "JSON: invalid syntax.",
    invalidGameId: () => "polemicaId: expected a string containing only digits.",
    invalidComment: () => "comment: expected a string.",
    commentHeading: (id, url) => `Игра #${id}${url ? ` - ${url}` : ""}`,
    bestMoveBlack: (seats) => `${seats.join(", ")} — черные`,
    bestMoveRed: (seats) => `${seats.join(", ")} — красные`,
    bestMoveWheel: (seat) => `${seat} — руль`,
    invalidCommentHeading: (id) => `comment: expected first line «Игра #${id}» with an optional matching Polemica link.`,
    invalidWinner: () => 'winner: expected "Мирные" or "Мафия".',
    invalidPlayers: () => "players: expected an array.",
    invalidPlayer: (field) => `${field}: expected a player object.`,
    invalidString: (field) => `${field}: expected a non-empty single-line string.`,
    invalidProfileId: (field) => `${field}: expected a positive integer or null.`,
    invalidSeat: (field) => `${field}: expected an integer from 1 to 10.`,
    duplicateSeat: (field, seat) => `${field}: seat ${seat} is duplicated.`,
    invalidRole: (field) => `${field}: expected "Мирный", "Шериф", "Мафия" or "Дон".`,
    invalidAdjustment: (field) => `${field}: expected a finite number with at most two decimal places.`,
    invalidFouls: (field) => `${field}: expected an integer from 0 to 5.`,
    invalidShouldFillBestMove: () => "shouldFillBestMove: expected a boolean.",
    invalidBestMove: () => "bestMove: expected an object.",
    bestMoveRequiresFirstShot: () => "bestMove: requires firstShot.",
    unknownBestMoveField: (field) => `bestMove.${field}: unknown field.`,
    invalidBestMoveList: (field) => `${field}: expected an array of seats.`,
    duplicateBestMoveSeat: (field) => `${field}: seats must be distinct.`,
    overlappingBestMoveSeat: (seat) => `bestMove: seat ${seat} is listed as both black and red.`,
    invalidControl: (name) => `${name}: expected one enabled control in the correct part of the form.`,
    invalidEnded: () => 'Ended: expected the checkbox with value "true" before the hidden "false".',
    optionUnavailable: (name, value) => `${name}: option ${value} is unavailable.`,
    playerTableMissing: () => "GamePlayers: player table is missing.",
    invalidPlayerRow: (name, seat) => `${name}: expected a unique row for seat ${seat}.`,
    invalidPlayerNameInput: (name) => `${name}: expected one enabled nickname input.`,
    invalidFoulCounter: (seat) => `fouls (seat ${seat}): expected one counter in the player row.`,
    invalidForm: () => "Id: the current game form could not be verified against the URL.",
    playerFieldAtSeat: (field, seat) => `${field} (seat ${seat})`,
    fieldMismatchAtSeat: (seat, field) => `seat ${seat} / ${field}`,
    formDataMismatch: (fields) => `FormData differs from the import: ${fields.join(", ")}.`,
    commentSaveError: () => "Could not remember the imported comment for the next import.",
    settingsReadError: () => "[mafiauniverse-helper] Could not read the import setting",
  };

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function readString(value, field) {
    if (typeof value !== "string" || !value.trim() || /[\r\n]/u.test(value)) {
      throw new Error(MESSAGES.invalidString(field));
    }
    return value;
  }

  function readProfileId(value, field) {
    if (value === null) {
      return null;
    }
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new Error(MESSAGES.invalidProfileId(field));
    }
    return String(value);
  }

  function readSeat(value, field) {
    if (!SEATS.includes(value)) {
      throw new Error(MESSAGES.invalidSeat(field));
    }
    return value;
  }

  function readAdjustment(value, field) {
    if (Number.isFinite(value) && Number(value.toFixed(2)) === value) {
      const cents = Math.round(value * 100);
      if (Number.isSafeInteger(cents)) {
        return cents;
      }
    }
    throw new Error(MESSAGES.invalidAdjustment(field));
  }

  function readBestMoveSeats(value, field) {
    if (value === undefined) {
      return [];
    }
    if (!Array.isArray(value)) {
      throw new Error(MESSAGES.invalidBestMoveList(field));
    }
    const seats = value.map((seat, index) => readSeat(seat, `${field}[${index}]`));
    if (new Set(seats).size !== seats.length) {
      throw new Error(MESSAGES.duplicateBestMoveSeat(field));
    }
    return seats;
  }

  function readBestMove(value, firstShot) {
    if (value === undefined) {
      return undefined;
    }
    if (!isObject(value)) {
      throw new Error(MESSAGES.invalidBestMove());
    }
    if (firstShot === undefined) {
      throw new Error(MESSAGES.bestMoveRequiresFirstShot());
    }
    for (const field of Object.keys(value)) {
      if (!BEST_MOVE_FIELDS.has(field)) {
        throw new Error(MESSAGES.unknownBestMoveField(field));
      }
    }
    const black = readBestMoveSeats(value.black, "bestMove.black");
    const red = readBestMoveSeats(value.red, "bestMove.red");
    const overlap = black.find((seat) => red.includes(seat));
    if (overlap !== undefined) {
      throw new Error(MESSAGES.overlappingBestMoveSeat(overlap));
    }
    const wheel = value.wheel === undefined ? undefined : readSeat(value.wheel, "bestMove.wheel");
    return { black, red, wheel };
  }

  function hasAnotherObject(text) {
    const trimmed = text.trimStart();
    if (!/^[\[{]/u.test(trimmed)) {
      return false;
    }

    // NOTE: Treat each JSON string as a single token, even if it is unterminated.
    const tokens = trimmed.matchAll(/"(?:[^"\\]|\\[\s\S])*"?|[\[\]{}]/gu);
    let depth = 0;
    for (const match of tokens) {
      const [token] = match;
      if (token.startsWith('"')) {
        continue;
      }
      const isOpening = token === "{" || token === "[";
      depth += isOpening ? 1 : -1;
      if (depth === 0) {
        return /^\s*,?\s*[\[{]/u.test(trimmed.slice(match.index + 1));
      }
    }
    return false;
  }

  function readGame(text) {
    let game;
    try {
      game = JSON.parse(text);
    } catch {
      throw new Error(hasAnotherObject(text) ? MESSAGES.singleGameRequired() : MESSAGES.invalidJson());
    }
    if (!isObject(game) || Object.hasOwn(game, "games")) {
      throw new Error(MESSAGES.singleGameRequired());
    }
    const id = game.polemicaId;
    if (typeof id !== "string" || !GAME_ID.test(id)) {
      throw new Error(MESSAGES.invalidGameId());
    }
    if (typeof game.comment !== "string") {
      throw new Error(MESSAGES.invalidComment());
    }
    const rawComment = game.comment.replace(/\r\n?/gu, "\n");
    const [heading, noteId] = NOTE_HEADING.exec(rawComment) ?? [];
    if (noteId !== id) {
      throw new Error(MESSAGES.invalidCommentHeading(id));
    }
    const inputComment = MESSAGES.commentHeading(id, POLEMICA_MATCH_URL + id) + rawComment.slice(heading.length);
    const postfix = game.gameNamePostfix;
    const gameNamePostfix = postfix === undefined
      ? undefined
      : readString(typeof postfix === "string" ? postfix.trim() : postfix, "gameNamePostfix");
    const host = readString(game.host, "host");
    const hostId = readProfileId(game.hostId ?? null, "hostId");
    const winnerId = WINNERS.get(game.winner);
    if (winnerId === undefined) {
      throw new Error(MESSAGES.invalidWinner());
    }

    if (!Array.isArray(game.players)) {
      throw new Error(MESSAGES.invalidPlayers());
    }
    const players = new Map();
    game.players.forEach((player, index) => {
      const field = `players[${index}]`;
      if (!isObject(player)) {
        throw new Error(MESSAGES.invalidPlayer(field));
      }
      const seat = readSeat(player.seat, `${field}.seat`);
      if (players.has(seat)) {
        throw new Error(MESSAGES.duplicateSeat(`${field}.seat`, seat));
      }
      const roleId = ROLES.get(player.role);
      const atSeat = (property) => MESSAGES.playerFieldAtSeat(`${field}.${property}`, seat);
      if (roleId === undefined) {
        throw new Error(MESSAGES.invalidRole(atSeat("role")));
      }
      const { fouls } = player;
      if (fouls !== undefined && (!Number.isInteger(fouls) || fouls < 0 || fouls > 5)) {
        throw new Error(MESSAGES.invalidFouls(atSeat("fouls")));
      }
      players.set(seat, {
        nick: readString(player.nick, atSeat("nick")),
        profileId: readProfileId(player.muId, atSeat("muId")),
        roleId,
        cents: readAdjustment(player.adjustment, atSeat("adjustment")),
        fouls,
      });
    });

    const firstShot = game.firstShot === undefined ? undefined : readSeat(game.firstShot, "firstShot");
    const { shouldFillBestMove = false } = game;
    if (typeof shouldFillBestMove !== "boolean") {
      throw new Error(MESSAGES.invalidShouldFillBestMove());
    }
    const bestMove = readBestMove(game.bestMove, firstShot);
    const comment = appendBestMove(inputComment, bestMove);
    const tableBestMove = shouldFillBestMove && bestMove?.black.length ? bestMove.black.join(",") : undefined;
    return { id, comment, inputComment, host, hostId, winnerId, gameNamePostfix, players, firstShot, tableBestMove };
  }

  function getGameForm() {
    const match = EDIT_PATH.exec(location.pathname);
    const form = document.querySelector("form#gameForm");
    if (!match || !form) {
      return null;
    }

    const [, guid] = match;
    if (!guid) {
      return form.querySelector(PLAYER_TABLE) ? form : null;
    }

    const [id, duplicate] = form.querySelectorAll('input[type="hidden"][name="Id"]');
    const matchesId = id?.form === form && id.value.toLowerCase() === guid.toLowerCase();
    return matchesId && !duplicate ? form : null;
  }

  function readFields(form) {
    const controls = [...form.elements];
    const byName = (name) => controls.filter((control) => control.name === name);

    return {
      get(scope, name, selector) {
        const [element, duplicate] = byName(name);
        if (!element || duplicate || !scope.contains(element) ||
            !element.matches(selector) || element.matches(":disabled")) {
          throw new Error(MESSAGES.invalidControl(name));
        }
        return element;
      },
      getEnded() {
        const [checkbox, fallback, extra] = byName("Ended");
        const isValid = checkbox?.matches(ENDED) &&
          !checkbox.matches(":disabled") && checkbox.value === "true" &&
          fallback?.matches(HIDDEN_INPUT) && fallback.value === "false" && !extra;
        if (!isValid) {
          throw new Error(MESSAGES.invalidEnded());
        }
        return checkbox;
      },
    };
  }

  function fieldName(index, name) {
    return `GamePlayers[${index}].${name}`;
  }

  function requireOption(select, value) {
    const option = [...select.options].find((item) => item.value === value);
    if (select.multiple || !option || option.matches(":disabled")) {
      throw new Error(MESSAGES.optionUnavailable(select.name, value));
    }
  }

  function existingProfile(nameInput, idInput, nick) {
    const value = idInput.value;
    const matchesNick = nameInput.value === nick && nameInput.defaultValue === nick;
    return matchesNick && isStoredProfileId(value) ? value : null;
  }

  function isStoredProfileId(value) {
    return GAME_ID.test(value) && /[1-9]/u.test(value);
  }

  function observeHostSelection(form) {
    const host = form.querySelector(HOST_NAME);
    const id = host?.nextElementSibling;
    if (!id?.matches(HOST_ID) || id.form !== form || host.form !== form) {
      return;
    }

    const observer = new MutationObserver((changes) => {
      const currentId = id.value;
      // NOTE: A failed import can change the ID before restoring its original value.
      const wasRestored = changes.length > 1 && changes[0].oldValue === currentId;
      if (!wasRestored && isStoredProfileId(currentId) && host.value.trim() &&
          host.defaultValue !== host.value) {
        host.defaultValue = host.value;
      }
    });
    // NOTE: The site updates the hidden LeadingId field after a host is selected.
    observer.observe(id, { attributeFilter: ["value"], attributeOldValue: true });
  }

  function formatCents(cents) {
    const whole = Math.floor(cents / 100);
    const fraction = String(cents % 100).padStart(2, "0");
    return `${whole},${fraction}`;
  }

  function foulText(value) {
    return value === "0" ? "" : value;
  }

  function commentKey(id) {
    return `polemicaComment:${id}`;
  }

  function appendBestMove(comment, bestMove) {
    if (!bestMove) {
      return comment;
    }

    const { black, red, wheel } = bestMove;
    const lines = [];
    if (black.length) {
      lines.push(MESSAGES.bestMoveBlack(black));
    }
    if (red.length) {
      lines.push(MESSAGES.bestMoveRed(red));
    }
    if (wheel !== undefined) {
      lines.push(MESSAGES.bestMoveWheel(wheel));
    }
    const existing = new Set(comment.split("\n").map((line) => line.trim()));
    return [comment, ...lines.filter((line) => !existing.has(line))].join("\n");
  }

  function importNote(value, game, previousComments) {
    const { comment, inputComment } = game;
    const candidates = [comment, inputComment].flatMap((text) => [
      text,
      text.replace(NOTE_HEADING, (_, id) => MESSAGES.commentHeading(id)),
    ]);
    const previous = [...candidates, ...previousComments]
      .filter((candidate) => value === candidate || value.startsWith(candidate + "\n"))
      .reduce((longest, candidate) => candidate.length > longest.length ? candidate : longest, "");

    const personalNote = previous
      ? value.slice(previous.length).replace(/^\n\n?/u, "")
      : value.replace(NOTE_HEADING_LINE, "");
    return personalNote ? `${comment}\n\n${personalNote}` : comment;
  }

  function planImport(form, game, comments) {
    const fields = readFields(form);
    const values = new Map();
    const knownNames = [];
    const scores = [];
    const foulCounters = new Map();
    const colors = new Map();
    const roles = new Map();
    const bestMoveVisibility = new Map();
    const warnings = [];
    const roster = [];

    const host = fields.get(form, "Leading.Name", TEXT_INPUT);
    const hostId = fields.get(form, "LeadingId", HIDDEN_INPUT);
    const profileId = game.hostId ?? existingProfile(host, hostId, game.host);
    values.set(host, game.host);
    values.set(hostId, profileId ?? "");
    if (profileId === null) {
      warnings.push(MESSAGES.hostProfileRequired(game.host));
    }

    const winner = fields.get(form, "GameWinnerId", "select");
    requireOption(winner, game.winnerId);
    values.set(winner, game.winnerId);
    const note = fields.get(form, "Note", "textarea#Note");
    const previousId = NOTE_HEADING.exec(note.value)?.[1];
    const previousComments = previousId ? comments[commentKey(previousId)] ?? [] : [];
    values.set(note, importNote(note.value, game, previousComments));
    if (game.gameNamePostfix !== undefined) {
      const title = fields.get(form, "Name", `${TEXT_INPUT}#Name`);
      const currentName = title.value;
      const suffix = ` - ${game.gameNamePostfix}`;
      if (!currentName.endsWith(suffix)) {
        values.set(title, currentName + suffix);
      }
    }
    const ended = fields.getEnded();

    const table = form.querySelector(PLAYER_TABLE);
    if (!table) {
      throw new Error(MESSAGES.playerTableMissing());
    }
    const playerRows = [];
    for (const index of SEATS.keys()) {
      const position = fields.get(table, fieldName(index, "Position"), "input");
      const seat = Number(position.value);
      const row = position.closest("tr");
      const validSeat = SEATS.includes(seat) && position.value === String(seat);
      const isDuplicate = playerRows.some((player) => player.seat === seat || player.row === row);
      if (!validSeat || row?.closest("table") !== table || isDuplicate) {
        throw new Error(MESSAGES.invalidPlayerRow(position.name, position.value));
      }
      playerRows.push({ index, row, seat });
    }

    for (const { index, row, seat } of [...playerRows].sort((a, b) => a.seat - b.seat)) {
      const player = game.players.get(seat);
      const [name, duplicateName] = row.querySelectorAll(PLAYER_NAME);
      const playerField = (field, selector) => fields.get(row, fieldName(index, field), selector);

      if (player) {
        if (!name || duplicateName || name.form !== form ||
            !name.matches(TEXT_INPUT) || name.matches(":disabled")) {
          throw new Error(MESSAGES.invalidPlayerNameInput(fieldName(index, "PlayerName")));
        }
        const playerId = playerField("PlayerId", HIDDEN_INPUT);
        const nickname = playerField("NickName", HIDDEN_INPUT);
        const canReuseProfile = player.profileId === null && name.classList.contains("text-black");
        const id = canReuseProfile
          ? existingProfile(name, playerId, player.nick)
          : player.profileId;
        values.set(name, player.nick);
        values.set(playerId, id ?? "");
        values.set(nickname, id === null ? player.nick : "");
        colors.set(name, id !== null);
        if (player.profileId !== null) {
          knownNames.push(name);
        }
        roster.push(id === null ? MESSAGES.playerProfileRequired(player.nick) : player.nick);

        const role = playerField("GameRoleId", "select");
        requireOption(role, player.roleId);
        values.set(role, player.roleId);
        roles.set(row, player.roleId);

        for (const [field, cents] of [
          ["BonusScore", Math.max(player.cents, 0)],
          ["PenaltyScore", Math.max(-player.cents, 0)],
        ]) {
          const input = playerField(field, TEXT_INPUT);
          const value = formatCents(cents);
          values.set(input, value);
          colors.set(input, cents !== 0);
          if (input.value !== value) {
            scores.push(input);
          }
        }

        if (player.fouls !== undefined) {
          const foul = playerField("Foul", HIDDEN_INPUT);
          const [counter, duplicate] = row.querySelectorAll(".hasfoul");
          if (!counter || duplicate) {
            throw new Error(MESSAGES.invalidFoulCounter(seat));
          }
          values.set(foul, String(player.fouls));
          foulCounters.set(foul, counter);
        }
      } else {
        roster.push(MESSAGES.seatSkipped());
      }

      const techPenalty = row.querySelector(`input[name="${fieldName(index, "TechPenaltyScore")}"]`);
      const techValue = Number(techPenalty?.value.replace(",", "."));
      if (Number.isFinite(techValue) && techValue !== 0) {
        const nick = player?.nick ?? name?.value;
        warnings.push(MESSAGES.technicalPenalty(seat, nick, techPenalty.value));
      }

      if (game.firstShot !== undefined) {
        const killed = playerField("KilledFirst", HIDDEN_INPUT);
        const bestMove = playerField("BestMove", TEXT_INPUT);
        const isFirst = seat === game.firstShot;
        values.set(killed, isFirst ? "true" : "False");
        if (isFirst && game.tableBestMove !== undefined) {
          // NOTE: Write the full list without triggering the site's change handler, which truncates it to three seats.
          values.set(bestMove, game.tableBestMove);
        }
        bestMoveVisibility.set(bestMove, isFirst);
      }
    }

    const changedInputs = [...knownNames, ...scores];
    return { values, ended, changedInputs, foulCounters, colors, roles, bestMoveVisibility, warnings, roster, playerRows };
  }

  function captureField(field) {
    if (field instanceof HTMLSelectElement) {
      const selectedIndex = field.selectedIndex;
      const defaults = [...field.options].map((option) => option.defaultSelected);
      return () => {
        [...field.options].forEach((option, index) => {
          option.defaultSelected = defaults[index];
        });
        field.selectedIndex = selectedIndex;
      };
    }
    const { value, defaultValue } = field;
    const restoreDefault = field instanceof HTMLInputElement
      ? captureAttribute(field, "value")
      : () => { field.defaultValue = defaultValue; };
    return () => {
      field.value = value;
      restoreDefault();
    };
  }

  function captureAttribute(element, attribute) {
    const value = element.getAttribute(attribute);
    return () => {
      if (value === null) {
        element.removeAttribute(attribute);
      } else {
        element.setAttribute(attribute, value);
      }
    };
  }

  function verifyForm(form, plan) {
    const data = new FormData(form);
    const errors = [];
    for (const [field, expected] of plan.values) {
      if (field.matches(PLAYER_NAME)) {
        if (field.value !== expected || field.defaultValue !== expected) {
          const position = field.closest("tr").querySelector('input[name$=".Position"]');
          errors.push(position.name.replace(/\.Position$/u, ".PlayerName"));
        }
      } else {
        const submitted = data.getAll(field.name);
        const counter = plan.foulCounters.get(field);
        const counterMismatch = counter && counter.textContent !== foulText(expected);
        if (submitted.length !== 1 || submitted[0] !== expected || counterMismatch) {
          errors.push(field.name);
        }
      }
    }
    if (data.get("Ended") !== "true") {
      errors.push("Ended");
    }
    if (errors.length) {
      const labels = errors.map((name) => {
        const match = /^GamePlayers\[(\d+)\]\.(.+)$/u.exec(name);
        return match ? MESSAGES.fieldMismatchAtSeat(plan.playerRows[Number(match[1])].seat, match[2]) : name;
      });
      throw new Error(MESSAGES.formDataMismatch(labels));
    }
  }

  function closeAutocomplete(form) {
    // NOTE: The best-move field can reopen suggestions while it has focus.
    form.querySelector(`${AUTOCOMPLETE_INPUT}.bestMoveInput:focus`)?.blur();
    for (const input of form.querySelectorAll(AUTOCOMPLETE_INPUT)) {
      // NOTE: The site's blur handler closes the menu and cancels pending searches.
      input.dispatchEvent(new FocusEvent("blur"));
    }
  }

  function applyImport(form, plan) {
    const { values, ended, changedInputs, foulCounters, colors, roles, bestMoveVisibility } = plan;
    const restore = [...values.keys()].map(captureField);
    for (const element of [...colors.keys(), ...roles.keys()]) {
      restore.push(captureAttribute(element, "class"));
    }
    for (const input of bestMoveVisibility.keys()) {
      restore.push(captureAttribute(input, "style"), captureAttribute(input, "hidden"));
    }
    for (const counter of foulCounters.values()) {
      const children = [...counter.childNodes];
      restore.push(() => counter.replaceChildren(...children));
    }
    const { checked } = ended;
    restore.push(captureAttribute(ended, "checked"), () => {
      ended.checked = checked;
    });

    try {
      closeAutocomplete(form);
      for (const [field, value] of values) {
        if (field instanceof HTMLSelectElement) {
          const selected = [...field.options].find((option) => option.value === value);
          for (const option of field.options) {
            option.defaultSelected = option === selected;
          }
        } else {
          field.defaultValue = value;
        }
        field.value = value;
      }
      for (const [field, counter] of foulCounters) {
        counter.textContent = foulText(values.get(field));
      }
      ended.defaultChecked = true;
      ended.checked = true;
      for (const [row, roleId] of roles) {
        row.classList.remove("role_", "role_1", "role_2", "role_3", "role_4");
        row.classList.add(`role_${roleId}`);
      }
      for (const [input, isFirst] of bestMoveVisibility) {
        if (isFirst) {
          input.hidden = false;
        }
        input.style.display = isFirst ? "" : "none";
        if (isFirst && getComputedStyle(input).display === "none") {
          input.style.display = "inline-block";
        }
      }

      for (const input of changedInputs) {
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
      // NOTE: The site's score handler recognizes only "0,0" as zero.
      for (const [input, isBlack] of colors) {
        input.classList.toggle("text-black", isBlack);
        input.classList.toggle("text-light", !isBlack);
      }
      verifyForm(form, plan);
    } catch (error) {
      restore.forEach((reset) => reset());
      throw error;
    }
  }

  function textElement(tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  function mountPanel(form) {
    const panel = document.createElement("section");
    panel.id = PANEL_ID;
    panel.className = "mu-game-import";
    panel.setAttribute("aria-labelledby", "mu-game-import-heading");
    panel.innerHTML = `
      <header class="mu-game-import__header">
        <h2 class="mu-game-import__title" id="mu-game-import-heading">${MESSAGES.heading()}</h2>
        <button class="mu-game-import__button" type="button">${MESSAGES.insert()}</button>
      </header>
      <textarea class="mu-game-import__json" id="mu-game-import-json" rows="10" spellcheck="false" aria-labelledby="mu-game-import-heading"></textarea>
      <div class="mu-game-import__status" role="status"></div>
      <div class="mu-game-import__details"></div>`;
    const text = panel.querySelector(".mu-game-import__json");
    const button = panel.querySelector(".mu-game-import__button");
    const status = panel.querySelector(".mu-game-import__status");
    const details = panel.querySelector(".mu-game-import__details");
    text.value = GAME_JSON_TEMPLATE;

    function clearFeedback() {
      status.textContent = "";
      details.replaceChildren();
    }

    text.addEventListener("paste", () => {
      if (text.value === GAME_JSON_TEMPLATE) {
        text.select();
      }
    });
    text.addEventListener("input", () => {
      clearFeedback();
      if (!text.value.trim()) {
        return;
      }
      try {
        readGame(text.value);
      } catch (error) {
        status.textContent = error.message;
      }
    });
    button.addEventListener("click", async () => {
      if (panel.hidden || button.disabled) {
        return;
      }
      clearFeedback();
      try {
        const source = text.value;
        const game = readGame(source);
        const currentNote = form.querySelector("textarea#Note")?.value ?? "";
        const previousId = NOTE_HEADING.exec(currentNote)?.[1];
        const key = commentKey(game.id);
        const keys = previousId && previousId !== game.id ? [key, commentKey(previousId)] : [key];
        button.disabled = true;
        const comments = await chrome.storage.local.get(keys);
        if (panel.hidden || text.value !== source) {
          return;
        }
        if (getGameForm() !== form) {
          throw new Error(MESSAGES.invalidForm());
        }
        const plan = planImport(form, game, comments);
        applyImport(form, plan);
        const gameLink = textElement("a", MESSAGES.commentHeading(game.id));
        gameLink.href = POLEMICA_MATCH_URL + game.id;
        gameLink.target = "_blank";
        gameLink.rel = "noopener";
        status.replaceChildren(MESSAGES.filled(), gameLink);
        const roster = document.createElement("ol");
        roster.className = "mu-game-import__roster";
        roster.append(...plan.roster.map((entry) => textElement("li", entry)));
        details.append(...plan.warnings.map((warning) => textElement("p", warning, "mu-game-import__warning")), roster);
        const knownComments = comments[key] ?? [];
        if (!knownComments.includes(game.comment)) {
          try {
            await chrome.storage.local.set({ [key]: [...knownComments, game.comment] });
          } catch {
            details.append(textElement("p", MESSAGES.commentSaveError(), "mu-game-import__warning"));
          }
        }
      } catch (error) {
        status.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });

    form.before(panel);
  }

  function showImportPanel(enabled) {
    const panel = document.getElementById(PANEL_ID);
    if (panel) {
      panel.hidden = !enabled;
    } else if (enabled) {
      const form = getGameForm();
      if (form) {
        mountPanel(form);
      }
    }
  }

  const form = getGameForm();
  if (!form || document.getElementById(PANEL_ID)) {
    return;
  }

  observeHostSelection(form);
  let settingsChanged = false;
  chrome.storage.local.onChanged.addListener((changes) => {
    if (Object.hasOwn(changes, IMPORT_SETTING)) {
      settingsChanged = true;
      showImportPanel(changes[IMPORT_SETTING].newValue !== false);
    }
  });
  chrome.storage.local.get(IMPORT_SETTING)
    .then((settings) => {
      if (!settingsChanged) {
        showImportPanel(settings[IMPORT_SETTING] !== false);
      }
    })
    .catch((error) => console.error(MESSAGES.settingsReadError(), error));
})();
