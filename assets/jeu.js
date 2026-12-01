// Le carnet conserve un enregistrement par badge pour éviter qu’un onglet en écrase un autre.
export function creerJeu({ challenges, pointsPerBadge }, { lieux, visiter, lireFiche }) {
  const trigger = document.getElementById('btn-jeu');
  const triggerLabel = document.getElementById('jeu-libelle');
  const dialog = document.getElementById('jeu-dialog');
  const title = document.getElementById('jeu-titre');
  const content = document.getElementById('jeu-contenu');
  const footer = document.getElementById('jeu-pied');
  const entries = new Map(challenges.map(challenge => [challenge.id, challenge]));
  const prefix = `campus-biotechs:jeu:v1:${new URL('./', document.baseURI).pathname}:`;
  const badgeKey = id => `badge:${id}`;
  const selections = new Map();
  let canSave = true;
  let nearby;

  function read(key) {
    try {
      return localStorage.getItem(prefix + key);
    } catch {
      canSave = false;
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(prefix + key, value);
    } catch {
      canSave = false;
    }
  }

  const earned = new Set(challenges.filter(({ id }) => read(badgeKey(id)) === '1').map(({ id }) => id));
  let playing = read('mode') === '1';

  function element(tag, className, label) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (label !== undefined) node.textContent = label;
    return node;
  }

  function button(label, action, className = 'jeu-button') {
    const node = element('button', className, label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  function refreshTrigger() {
    const ready = playing && nearby && !earned.has(nearby.id);
    trigger.classList.toggle('jeu-disponible', Boolean(ready));
    triggerLabel.textContent = ready ? 'Énigme' : playing ? 'Carnet' : 'Jeu';
    const label = ready ? `Énigme : ${nearby.title}` : `Jeu du campus, ${earned.size} badges sur ${challenges.length}`;
    trigger.setAttribute('aria-label', label);
    trigger.title = label;
  }

  function setPlaying(value) {
    playing = value;
    write('mode', value ? '1' : '0');
    refreshTrigger();
  }

  function setLocation(id, asset) {
    const challenge = entries.get(id);
    nearby = challenge && (asset === undefined || asset === challenge.asset) ? challenge : undefined;
    refreshTrigger();
  }

  function startView(view, label) {
    dialog.dataset.view = view;
    title.textContent = label;
    content.replaceChildren();
    content.scrollTop = 0;
    footer.replaceChildren();
    footer.hidden = true;
  }

  function focusView() {
    if (!dialog.open) dialog.showModal();
    title.focus();
  }

  function badge(challenge, awarded) {
    const node = element('span', 'jeu-badge');
    node.setAttribute('aria-hidden', 'true');
    if (awarded) {
      node.classList.add('jeu-badge-obtenu');
      node.style.setProperty('--jeu-couleur-badge', lieux[challenge.id].color);
    }
    if (awarded && challenge.badge.image) {
      const image = element('img');
      image.alt = '';
      image.src = challenge.badge.image;
      node.append(image);
    } else {
      node.textContent = challenge.badge.mark;
    }
    return node;
  }

  function score() {
    const meter = element('div', 'jeu-score');
    const badges = element('div', 'jeu-total');
    badges.append(element('strong', '', `${earned.size} / ${challenges.length}`), element('span', '', 'Badges'));
    const points = element('div', 'jeu-total');
    points.append(element('strong', '', String(earned.size * pointsPerBadge)), element('span', '', 'Points'));
    const bar = element('progress', 'jeu-progress');
    bar.max = challenges.length;
    bar.value = earned.size;
    bar.setAttribute('aria-label', 'Badges obtenus');
    meter.append(badges, points, bar);
    return meter;
  }

  function showBoard(moveFocus = true) {
    const previousTile = document.activeElement?.dataset.challenge;
    const scroll = content.scrollTop;
    startView('carnet', 'Carnet du campus');
    const completed = earned.size === challenges.length;
    const intro = completed
      ? 'Collection complète. Tu as résolu toutes les énigmes du campus !'
      : `Explore les pavillons. Chaque énigme résolue rapporte un badge et ${pointsPerBadge} points.`;
    content.append(score(), element('p', 'jeu-intro', intro));

    const actions = element('div', 'jeu-actions');
    if (playing && nearby && !earned.has(nearby.id)) {
      actions.append(button('Résoudre l’énigme ici', () => showChallenge(nearby), 'jeu-button jeu-principal'));
    }
    actions.append(button(playing ? 'Mettre le jeu en pause' : 'Activer les énigmes', () => {
      setPlaying(!playing);
      showBoard();
    }, playing ? 'jeu-button' : 'jeu-button jeu-principal'));
    content.append(actions);

    const grid = element('div', 'jeu-grille');
    challenges.forEach(challenge => {
      const { id } = challenge;
      const location = lieux[id];
      const awarded = earned.has(id);
      const tile = button('', () => {
        if (earned.has(id)) {
          showReward(challenge);
        } else {
          setPlaying(true);
          if (nearby === challenge) {
            showChallenge(challenge);
          } else {
            dialog.close();
            visiter(challenge);
            trigger.focus({ preventScroll: true });
          }
        }
      }, 'jeu-tuile');
      tile.dataset.challenge = id;
      tile.classList.toggle('jeu-tuile-obtenue', awarded);
      const details = element('span', 'jeu-tuile-texte');
      details.append(
        element('strong', '', challenge.badge.name),
        element('span', '', location.name),
        element('span', 'jeu-tuile-lieu', awarded ? 'Badge obtenu' : location.room),
      );
      tile.append(badge(challenge, awarded), details);
      grid.append(tile);
    });
    content.append(grid, element('p', 'jeu-stockage', canSave
      ? 'Tes badges sont sauvegardés dans ce navigateur.'
      : 'Ce navigateur bloque la sauvegarde. Tes badges sont disponibles pendant cette visite.'));
    if (moveFocus) {
      focusView();
    } else {
      content.scrollTop = scroll;
      [...grid.children].find(tile => tile.dataset.challenge === previousTile)?.focus({ preventScroll: true });
    }
  }

  function showChallenge(challenge) {
    if (earned.has(challenge.id)) {
      showReward(challenge);
      return;
    }
    startView('enigme', challenge.title);
    const location = lieux[challenge.id];
    content.append(
      element('p', 'jeu-lieu', location.name),
      element('p', 'jeu-intro', challenge.scenario),
    );

    const form = element('form', 'jeu-form');
    form.id = 'jeu-reponses';
    const fieldset = element('fieldset', 'jeu-choix');
    fieldset.append(element('legend', '', challenge.question));
    const ordered = challenge.type === 'order';
    const single = challenge.type === 'choice';
    const selection = selections.get(challenge.id) ?? new Set();
    selections.set(challenge.id, selection);
    const instructions = ordered
      ? 'Appuie sur les cartes dans l’ordre. Un second appui retire la carte.'
      : single ? 'Choisis une réponse.' : `Choisis ${challenge.answer.length} réponses.`;
    const help = element('p', 'jeu-consigne', instructions);
    help.id = 'jeu-consigne';
    fieldset.setAttribute('aria-describedby', help.id);
    fieldset.append(help);

    const choices = challenge.items.map((item, index) => {
      const marker = element('span', 'jeu-selection');
      marker.setAttribute('aria-hidden', 'true');
      const choice = button('', () => {
        if (selection.has(index)) selection.delete(index);
        else {
          if (single) selection.clear();
          selection.add(index);
        }
        feedback.textContent = '';
        refreshChoices();
      }, 'jeu-option');
      choice.append(marker, element('span', '', item));
      fieldset.append(choice);
      return { choice, marker };
    });
    const feedback = element('p', 'jeu-feedback');
    feedback.setAttribute('role', 'status');
    const submit = element('button', 'jeu-button jeu-principal', 'Valider');
    submit.type = 'submit';
    submit.setAttribute('form', form.id);

    function refreshChoices() {
      const selected = [...selection];
      choices.forEach(({ choice, marker }, index) => {
        const position = selected.indexOf(index);
        const pressed = position >= 0;
        choice.setAttribute('aria-pressed', String(pressed));
        marker.textContent = pressed ? ordered ? String(position + 1) : '✓' : '';
        if (ordered) {
          choice.setAttribute('aria-label', pressed
            ? `Étape ${position + 1}. ${challenge.items[index]}`
            : challenge.items[index]);
        }
      });
      submit.disabled = selected.length !== challenge.answer.length;
    }

    const clue = element('details', 'jeu-indice');
    clue.append(element('summary', '', 'Un indice'), element('p', '', challenge.hint));
    if (challenge.clue) {
      clue.append(button(`Lire « ${challenge.clue} »`, () => {
        dialog.close();
        lireFiche(challenge);
      }, 'jeu-lire'));
    }
    const actions = element('div', 'jeu-actions');
    actions.append(submit, button('Mes badges', () => showBoard()));
    footer.append(feedback, actions);
    footer.hidden = false;
    form.append(fieldset, clue);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (submit.disabled) return;
      const selected = [...selection];
      const correct = ordered
        ? challenge.answer.every((index, position) => selected[position] === index)
        : challenge.answer.every(index => selection.has(index));
      if (!correct) {
        feedback.textContent = 'Essaie encore. Tu peux modifier tes choix ou relire l’indice.';
        return;
      }

      const first = !earned.has(challenge.id);
      earned.add(challenge.id);
      write(badgeKey(challenge.id), '1');
      selections.delete(challenge.id);
      refreshTrigger();
      showReward(challenge, first);
    });
    content.append(form);
    refreshChoices();
    focusView();
  }

  function showReward(challenge, first = false) {
    startView('enigme', first ? 'Badge obtenu !' : challenge.title);
    const result = element('div', 'jeu-recompense');
    const text = element('div');
    text.append(element('h3', '', challenge.badge.name), element('p', '', first
      ? `+${pointsPerBadge} points`
      : `${pointsPerBadge} points gagnés`));
    result.append(badge(challenge, true), text);
    const actions = element('div', 'jeu-actions');
    actions.append(
      button('Mes badges', () => showBoard(), 'jeu-button jeu-principal'),
      button('Continuer la visite', () => dialog.close()),
    );
    content.append(result, element('p', 'jeu-intro', challenge.explanation), score(), actions);
    focusView();
  }

  trigger.addEventListener('click', () => {
    if (playing && nearby && !earned.has(nearby.id)) showChallenge(nearby);
    else showBoard();
  });
  window.addEventListener('storage', event => {
    if (event.key !== null && !event.key.startsWith(prefix)) return;
    playing = read('mode') === '1';
    for (const { id } of challenges) {
      if (read(badgeKey(id)) === '1') earned.add(id);
      else if (canSave) earned.delete(id);
    }
    refreshTrigger();
    if (dialog.open && dialog.dataset.view === 'carnet') showBoard(false);
  });
  trigger.hidden = false;
  refreshTrigger();
  return { setLocation };
}
