const en = {
  title: 'Messy Room', tag: 'Tidy up, get pocket money, brave the next chaos.',
  play: 'Play', cont: 'Continue: home {0}', speed: 'Speed tidy', together: 'Play together', settings: 'Settings', back: 'Back', close: 'Close',
  loading: 'Unpacking the toys …', failed: 'The game could not be loaded. Check the connection and reload the page.', reload: 'Reload',
  name: 'Your name', child: 'Child', prev: 'Previous child', next: 'Next child',
  lang: 'Language', sound: 'Sound', on: 'On', off: 'Off', reset: 'Start over', resetAsk: 'Really delete your home, coins and tools?', resetYes: 'Yes, start over', cancel: 'Cancel', privacy: 'Privacy', imprint: 'Legal notice', credits: '3D models: Kay Lousberg and Kenney (CC0)',
  togetherText: 'Two to four players, each on their own phone or computer.', open: 'Open a room', enter: 'Enter a code', join: 'Join', joining: 'Connecting …', opening: 'Opening the room …',
  code: 'Room code', share: 'Send link', copied: 'Link copied', players: 'Players', waitHost: 'The host starts the game.', start: 'Start', leave: 'Leave', you: 'you',
  coop: 'Co-op', coopText: 'One home, one purse. You tidy the host’s home together.', versus: 'Versus', versusText: 'Everyone gets the same room. Fastest wins, and combos dump mess on the leader.', needTwo: 'Versus needs at least two players.',
  e_notfound: 'No room with this code. Check the code and that the host still has the page open.', e_network: 'No connection. Try another network, for example the same Wi-Fi.', e_full: 'This room already has four players.', e_version: 'The devices have different versions of the game. Reload the page on all of them.', e_lost: 'The connection to the host is gone.',
  shop: 'Wish list', full: 'Full!', newToy: 'New: {0}.', nextToy: 'Waiting there: {0}.', wilder: 'The toys are getting wilder.', maxed: 'Complete', level: 'Level {0}',
  arms: 'Strong arms', arms_d: 'Carry more: {0} things', shoes: 'Fast slippers', shoes_d: 'Walk faster', grabber: 'Grabber', grabber_d: 'Reach further', boxes: 'Better boxes', boxes_d: '25% more pay for everything', robot: 'Robot vacuum', robot_d: 'Takes rubbish to the bin',
  bricks: 'Building bricks', bricks_d: 'Bricks everywhere. Ouch!', craft: 'Craft table', craft_d: 'Paper balls and books everywhere.', cars: 'Car track', cars_d: 'Cars shoot across the room.', snacks: 'Snack corner', snacks_d: 'Cans, cores and pizza boxes.', pet: 'Pet', pet_d: 'Steals socks and rides the robot.',
  chaos: 'Chaos', knock: 'Knock, knock! Room check in {0}', visit3: 'Spotless!', visit2: 'Well done!', visit1: 'Hmm, all right.', visit0: 'What a mess!', found: 'And what is that under the bed?', pay: '+{0} coins',
  shove: 'Under the bed', dash: 'Dash', creak: 'The bed is creaking …', burst: 'The bed has burst!', ride: 'The pet is riding the robot!',
  goal: 'New home!', goalText: 'You have enough stars to move. Your tools come along.', goalLast: 'You have tidied every kind of home. From here on it goes on endlessly.', move: 'Move', later: 'Stay a bit', moveBtn: 'Move to the next home', waitMove: 'The host decides when you move.', home: 'Home {0}',
  t_single: 'One room', t_double: 'Two rooms', t_loft: 'Two storeys', t_loftDouble: 'Three rooms on two storeys', t_quad: 'Four rooms on two storeys',
  h_walk_touch: 'Drag your finger to walk. Walk over things to pick them up.', h_walk_keys: 'Walk with W A S D or the arrow keys, or hold the mouse button. Walk over things to pick them up.', h_put: 'Take them to the place with the same sign.', h_buy: 'You have enough coins. Open the wish list and buy something.', h_check: 'Before the room check, tidy as much as you can. In a hurry? Shove it under the bed.',
  pause: 'Pause', resume: 'Carry on', quit: 'To the menu', round: 'Round {0} of {1}', left: '{0} left', go: 'Go!', done: 'Tidy!', waitOthers: 'Waiting for the others …', dumped: '{0} dumped mess on you!', result: 'Result', points: '{0} points', point: '1 point', nextRound: 'Next round', again: 'Play again', winner: '{0} wins!', tie: 'It is a tie!', time: '{0} s', best: 'Best time: {0} s', newBest: 'New best time!', timeUp: 'Time is up. {0} things were left.', waitNext: 'The next round starts soon. You are in from then on.', joined: '{0} is here', gone: '{0} has left', stars: 'Stars', coins: 'Coins'
};
export type Key = keyof typeof en;
const de: Record<Key, string> = {
  title: 'Chaos im Kinderzimmer', tag: 'Aufräumen, Taschengeld kassieren, das nächste Chaos bändigen.',
  play: 'Spielen', cont: 'Weiter: Zuhause {0}', speed: 'Blitz-Aufräumen', together: 'Zusammen spielen', settings: 'Einstellungen', back: 'Zurück', close: 'Schließen',
  loading: 'Spielzeug wird ausgepackt …', failed: 'Das Spiel konnte nicht geladen werden. Prüfe die Verbindung und lade die Seite neu.', reload: 'Neu laden',
  name: 'Dein Name', child: 'Kind', prev: 'Voriges Kind', next: 'Nächstes Kind',
  lang: 'Sprache', sound: 'Ton', on: 'An', off: 'Aus', reset: 'Neu anfangen', resetAsk: 'Dein Zuhause, die Münzen und alle Sachen wirklich löschen?', resetYes: 'Ja, neu anfangen', cancel: 'Abbrechen', privacy: 'Datenschutz', imprint: 'Impressum', credits: '3D-Modelle: Kay Lousberg und Kenney (CC0)',
  togetherText: 'Zwei bis vier Leute, jeder am eigenen Handy oder Computer.', open: 'Raum öffnen', enter: 'Code eingeben', join: 'Mitspielen', joining: 'Verbinde …', opening: 'Raum wird geöffnet …',
  code: 'Raum-Code', share: 'Link schicken', copied: 'Link kopiert', players: 'Mitspieler', waitHost: 'Der Gastgeber startet das Spiel.', start: 'Starten', leave: 'Verlassen', you: 'du',
  coop: 'Miteinander', coopText: 'Ein Zuhause, eine Kasse. Ihr räumt zusammen beim Gastgeber auf.', versus: 'Gegeneinander', versusText: 'Alle bekommen das gleiche Zimmer. Wer zuerst fertig ist, gewinnt. Kombos kippen dem Führenden Chaos ins Zimmer.', needTwo: 'Gegeneinander geht erst ab zwei Leuten.',
  e_notfound: 'Kein Raum mit diesem Code. Prüfe den Code und ob der Gastgeber die Seite noch offen hat.', e_network: 'Keine Verbindung. Versucht ein anderes Netz, zum Beispiel dasselbe WLAN.', e_full: 'In diesem Raum sind schon vier Leute.', e_version: 'Eure Geräte haben verschiedene Versionen des Spiels. Ladet die Seite überall neu.', e_lost: 'Die Verbindung zum Gastgeber ist weg.',
  shop: 'Wunschzettel', full: 'Voll!', newToy: 'Neu: {0}.', nextToy: 'Dort wartet: {0}.', wilder: 'Das Spielzeug wird wilder.', maxed: 'Komplett', level: 'Stufe {0}',
  arms: 'Starke Arme', arms_d: 'Mehr tragen: {0} Sachen', shoes: 'Flitze-Hausschuhe', shoes_d: 'Schneller laufen', grabber: 'Greifzange', grabber_d: 'Weiter greifen', boxes: 'Bessere Kisten', boxes_d: '25 % mehr Geld für alles', robot: 'Saugroboter', robot_d: 'Bringt Müll zum Eimer',
  bricks: 'Bausteine', bricks_d: 'Steinchen überall. Autsch!', craft: 'Basteltisch', craft_d: 'Überall Papierkugeln und Bücher.', cars: 'Autorampe', cars_d: 'Autos schießen durchs Zimmer.', snacks: 'Snack-Ecke', snacks_d: 'Dosen, Apfelreste, Pizzakartons.', pet: 'Haustier', pet_d: 'Klaut Socken und reitet den Roboter.',
  chaos: 'Chaos', knock: 'Klopf, klopf! Zimmerkontrolle in {0}', visit3: 'Blitzblank!', visit2: 'Gut gemacht!', visit1: 'Na ja, geht so.', visit0: 'Wie sieht’s denn hier aus!', found: 'Und was ist das da unterm Bett?', pay: '+{0} Münzen',
  shove: 'Unters Bett', dash: 'Flitzen', creak: 'Das Bett knarzt …', burst: 'Das Bett ist geplatzt!', ride: 'Das Haustier reitet den Roboter!',
  goal: 'Neues Zuhause!', goalText: 'Ihr habt genug Sterne für den Umzug. Eure Helfer kommen mit.', goalLast: 'Du hast jede Art von Zuhause aufgeräumt. Ab hier geht es endlos weiter.', move: 'Umziehen', later: 'Noch bleiben', moveBtn: 'Ins nächste Zuhause', waitMove: 'Der Gastgeber entscheidet, wann ihr umzieht.', home: 'Zuhause {0}',
  t_single: 'Ein Zimmer', t_double: 'Zwei Zimmer', t_loft: 'Zwei Stockwerke', t_loftDouble: 'Drei Zimmer auf zwei Stockwerken', t_quad: 'Vier Zimmer auf zwei Stockwerken',
  h_walk_touch: 'Zieh mit dem Finger, um zu laufen. Lauf über Sachen, um sie aufzuheben.', h_walk_keys: 'Lauf mit W A S D oder den Pfeiltasten, oder halte die Maustaste gedrückt. Lauf über Sachen, um sie aufzuheben.', h_put: 'Bring sie zum Platz mit dem gleichen Zeichen.', h_buy: 'Du hast genug Münzen. Öffne den Wunschzettel und kauf etwas.', h_check: 'Räum vor der Kontrolle so viel auf, wie du kannst. Keine Zeit? Ab damit unters Bett.',
  pause: 'Pause', resume: 'Weiter', quit: 'Zum Menü', round: 'Runde {0} von {1}', left: 'Noch {0}', go: 'Los!', done: 'Aufgeräumt!', waitOthers: 'Warte auf die anderen …', dumped: '{0} hat dir Chaos geschickt!', result: 'Ergebnis', points: '{0} Punkte', point: '1 Punkt', nextRound: 'Nächste Runde', again: 'Nochmal', winner: '{0} gewinnt!', tie: 'Unentschieden!', time: '{0} s', best: 'Bestzeit: {0} s', newBest: 'Neue Bestzeit!', timeUp: 'Die Zeit ist um. {0} Sachen lagen noch herum.', waitNext: 'Gleich beginnt die nächste Runde. Dann bist du dabei.', joined: '{0} ist da', gone: '{0} ist weg', stars: 'Sterne', coins: 'Münzen'
};
export type Lang = 'de' | 'en';
export const browserLang = (): Lang => ((navigator.languages?.[0] ?? navigator.language ?? 'en').toLowerCase().startsWith('de') ? 'de' : 'en');
let lang: Lang = 'en';
export const getLang = () => lang;
export function setLang(l: Lang) { lang = l; document.documentElement.lang = l; document.title = t('title'); }
export const t = (k: Key, ...a: Array<string | number>) => (lang === 'de' ? de : en)[k].replace(/\{(\d)\}/g, (_, i) => String(a[Number(i)] ?? ''));
export const texts = { en, de };
