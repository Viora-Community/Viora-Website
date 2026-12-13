/* Viora Community — channel purpose recognition and channel design presets.
   The classifier reads the community name/description, the channel name, its topic and its type.
   It is deterministic, so every member sees the same automatic design and no network round trip is needed.
   Owners and admins can replace the automatic result with a manual preset; the server stores that choice. */

export const DESIGN_PRESETS = {
  general: {
    id: 'general', label: 'Conversation', short: 'Chat', icon: 'chat',
    accent: '#8b5cf6', soft: '#2a1b4b', line: '#4c3575',
    tagline: 'A friendly place for everyday conversation.',
    promise: 'Warm, simple messages that keep the room moving.',
    placeholder: 'Message the community…',
    emptyTitle: 'Start the conversation',
    emptyBody: 'Share a thought, a question or a file. Everyone here can join in.',
    hints: ['Friendly layout', 'Easy replies', 'Media cards']
  },
  announcements: {
    id: 'announcements', label: 'Announcements', short: 'News', icon: 'megaphone',
    accent: '#f59e0b', soft: '#3a2a12', line: '#6b4e17',
    tagline: 'Official updates, clearly marked.',
    promise: 'Prominent posts, a strong author line and a quiet reading layout.',
    placeholder: 'Write an announcement…',
    emptyTitle: 'No announcements yet',
    emptyBody: 'Important community news will appear here. Admins and moderators can post.',
    hints: ['Pinned first', 'Author focus', 'Reading layout']
  },
  bugs: {
    id: 'bugs', label: 'Bug reports', short: 'Bugs', icon: 'bug',
    accent: '#fb7185', soft: '#3b1720', line: '#71303f',
    tagline: 'Report the problem. Track the fix.',
    promise: 'Structured reports with Open, Investigating and Fixed status.',
    placeholder: 'Describe the bug: steps, expected result, actual result…',
    emptyTitle: 'No bug reports yet',
    emptyBody: 'Found something broken? Describe what happened and the team can triage it here.',
    hints: ['Status tracking', 'Triage filters', 'Fix focus']
  },
  requests: {
    id: 'requests', label: 'Feature requests', short: 'Ideas', icon: 'sparkle',
    accent: '#22d3ee', soft: '#12333b', line: '#1f5c68',
    tagline: 'Collect ideas. Let the best ones rise.',
    promise: 'Suggestion cards with voting and a clear feedback queue.',
    placeholder: 'Share an idea and why it would help…',
    emptyTitle: 'No ideas yet',
    emptyBody: 'Suggest a feature, explain the problem it solves, and let members vote.',
    hints: ['Upvotes', 'Top ideas', 'Feedback cards']
  },
  help: {
    id: 'help', label: 'Help & support', short: 'Help', icon: 'help',
    accent: '#34d399', soft: '#12322a', line: '#23604f',
    tagline: 'Ask clearly. Find the answer. Mark it solved.',
    promise: 'Question-and-answer cards with a solved marker.',
    placeholder: 'Ask a question and add any details that help…',
    emptyTitle: 'No questions yet',
    emptyBody: 'Ask the community for help. When an answer works, mark it solved.',
    hints: ['Q&A layout', 'Solved answers', 'Support filters']
  },
  development: {
    id: 'development', label: 'Development', short: 'Dev', icon: 'terminal',
    accent: '#60a5fa', soft: '#14243d', line: '#284a78',
    tagline: 'Build, test and ship together.',
    promise: 'Code-friendly messages with a fast path to formatted code.',
    placeholder: 'Share a build note, API detail or code…',
    emptyTitle: 'No development notes yet',
    emptyBody: 'Share progress, a code sample or a deployment note with the team.',
    hints: ['Code blocks', 'Technical layout', 'Build notes']
  },
  showcase: {
    id: 'showcase', label: 'Showcase', short: 'Showcase', icon: 'camera',
    accent: '#f472b6', soft: '#3a1830', line: '#6d3058',
    tagline: 'Show what you made. Give credit. Get feedback.',
    promise: 'A visual gallery for projects, images and creations.',
    placeholder: 'Show your project and tell us about it…',
    emptyTitle: 'Nothing on display yet',
    emptyBody: 'Share a project, a screenshot or a finished piece. Images get a larger frame here.',
    hints: ['Gallery layout', 'Media first', 'Project cards']
  },
  'off-topic': {
    id: 'off-topic', label: 'Off-topic', short: 'Off-topic', icon: 'heart',
    accent: '#fbbf24', soft: '#382b13', line: '#6b541d',
    tagline: 'The relaxed corner of the community.',
    promise: 'Soft chat cards with less structure and more room to breathe.',
    placeholder: 'Say anything, keep it kind…',
    emptyTitle: 'A quiet corner',
    emptyBody: 'Talk about anything, share a joke, or start a relaxed conversation.',
    hints: ['Relaxed cards', 'Low pressure', 'Any topic']
  }
};

const PRESET_IDS = Object.keys(DESIGN_PRESETS);

export const COMMUNITY_BRANDS = {
  viora: {
    id: 'viora', label: 'Viora violet', description: 'Blue, violet and purple — the Viora identity.',
    accent: '#8b5cf6', accent2: '#4f7cff', accent3: '#c026d3', soft: '#2a1b4b',
    font: "'Inter', 'Segoe UI', system-ui, sans-serif"
  },
  ocean: {
    id: 'ocean', label: 'Ocean blue', description: 'Deep blue with a bright cyan edge.',
    accent: '#38bdf8', accent2: '#2563eb', accent3: '#22d3ee', soft: '#122b45',
    font: "'Avenir Next', 'Segoe UI', system-ui, sans-serif"
  },
  aurora: {
    id: 'aurora', label: 'Aurora', description: 'Cool green and teal with a soft glow.',
    accent: '#34d399', accent2: '#0ea5e9', accent3: '#a3e635', soft: '#12322a',
    font: "'Trebuchet MS', 'Segoe UI', sans-serif"
  },
  sunset: {
    id: 'sunset', label: 'Sunset', description: 'Warm coral, rose and amber.',
    accent: '#fb7185', accent2: '#f59e0b', accent3: '#f97316', soft: '#3b1d22',
    font: "'Palatino Linotype', 'Book Antiqua', Georgia, serif"
  },
  rose: {
    id: 'rose', label: 'Rose', description: 'Pink and plum for a creative space.',
    accent: '#f472b6', accent2: '#a855f7', accent3: '#fb7185', soft: '#3a1830',
    font: "'Gill Sans', 'Trebuchet MS', sans-serif"
  },
  mint: {
    id: 'mint', label: 'Mint', description: 'Soft mint with a calm blue base.',
    accent: '#5eead4', accent2: '#22d3ee', accent3: '#86efac', soft: '#11322f',
    font: "'Verdana', 'Segoe UI', sans-serif"
  }
};

const KEYWORDS = {
  announcements: ['announcement', 'announcements', 'announce', 'news', 'update', 'updates', 'release', 'releases', 'changelog', 'notice', 'notices', 'bulletin', 'important'],
  bugs: ['bug', 'bugs', 'bug report', 'bug reports', 'issue', 'issues', 'error', 'errors', 'defect', 'defects', 'crash', 'crashes', 'broken', 'breakage', 'triage', 'incident', 'incidents', 'outage', 'regression', 'regressions', 'qa', 'quality assurance', 'reproduce', 'reproduction'],
  requests: ['feature', 'features', 'feature request', 'feature requests', 'request', 'requests', 'idea', 'ideas', 'suggest', 'suggestion', 'suggestions', 'feedback', 'wishlist', 'roadmap', 'vote', 'votes', 'improvement', 'improvements', 'proposal', 'proposals'],
  help: ['help', 'support', 'question', 'questions', 'answer', 'answers', 'q and a', 'q a', 'faq', 'how to', 'how do i', 'troubleshooting', 'guidance', 'advice', 'ask', 'help desk', 'support desk'],
  development: ['dev', 'development', 'developer', 'developers', 'engineering', 'engineer', 'code', 'coding', 'programming', 'api', 'apis', 'backend', 'back end', 'frontend', 'front end', 'sdk', 'library', 'repository', 'repo', 'git', 'github', 'deploy', 'deployment', 'deployments', 'infra', 'infrastructure', 'database', 'technical', 'devlog', 'dev log', 'build', 'builds', 'compiler', 'runtime'],
  showcase: ['showcase', 'show and tell', 'show tell', 'show', 'showing', 'project', 'projects', 'creation', 'creations', 'art', 'artwork', 'gallery', 'screenshot', 'screenshots', 'portfolio', 'design', 'designs', 'photo', 'photos', 'photography', 'video', 'videos', 'music', 'made', 'maker', 'makers', 'work', 'works'],
  'off-topic': ['off topic', 'offtopic', 'random', 'lounge', 'chill', 'hangout', 'hang out', 'memes', 'meme', 'fun', 'social', 'cafe', 'coffee', 'watercooler', 'water cooler', 'spam', 'banter', 'nonsense', 'anything'],
  general: ['general', 'chat', 'main', 'lobby', 'welcome', 'introductions', 'introduce', 'introduction', 'hallway', 'talk', 'conversation', 'community', 'start here']
};

const normalize = value => String(value || '')
  .toLowerCase()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const hasPhrase = (text, phrase) => !!text && (' ' + text + ' ').includes(' ' + phrase + ' ');

function scoreFor(preset, name, topic, context) {
  let score = 0;
  const matches = [];
  for (const phrase of KEYWORDS[preset] || []) {
    let hit = 0;
    if (name === phrase) hit += 7;
    else if (hasPhrase(name, phrase)) hit += phrase.includes(' ') ? 4.2 : 2.8;
    if (topic === phrase) hit += 4.2;
    else if (hasPhrase(topic, phrase)) hit += phrase.includes(' ') ? 2.6 : 1.5;
    if (hasPhrase(context, phrase)) hit += phrase.includes(' ') ? 0.8 : 0.35;
    if (hit) { score += hit; matches.push(phrase); }
  }
  return { score, matches };
}

/** Rank every preset for a channel, best first. The community gives context to a vague channel name. */
export function rankChannelDesigns(channel = {}, community = {}) {
  const name = normalize(channel.name);
  const topic = normalize(channel.topic);
  const context = normalize((community.name || '') + ' ' + (community.description || ''));
  const ranked = PRESET_IDS.map((id, index) => {
    const result = scoreFor(id, name, topic, context);
    return { id, score: result.score, matches: result.matches, index };
  });
  if (channel.type === 'announcement') {
    const at = ranked.findIndex(x => x.id === 'announcements');
    const row = ranked.splice(at, 1)[0];
    row.score += 20;
    ranked.unshift(row);
  }
  ranked.sort((a, b) => b.score - a.score || a.index - b.index);
  const best = ranked[0];
  if (best.score < 1.2 && channel.type !== 'announcement') {
    const general = ranked.find(x => x.id === 'general');
    general.score = Math.max(general.score, 1.2);
    ranked.sort((a, b) => b.score - a.score || a.index - b.index);
  }
  return ranked;
}

/** The visual design for a channel, including the auto/manual source and the community brand. */
export function resolveChannelDesign(channel = {}, community = {}, override = null) {
  const raw = override || channel.design;
  const ranked = rankChannelDesigns(channel, community);
  const automatic = DESIGN_PRESETS[ranked[0].id];
  const manual = raw?.mode === 'manual' && DESIGN_PRESETS[raw.preset];
  const preset = manual ? DESIGN_PRESETS[raw.preset] : automatic;
  const brand = COMMUNITY_BRANDS[community.brand] || COMMUNITY_BRANDS.viora;
  return {
    ...preset,
    preset: preset.id,
    source: manual ? (raw?.by === 'ai' ? 'ai' : 'manual') : 'auto',
    confidence: ranked[0].id === preset.id ? ranked[0].score : 0,
    matched: ranked[0].matches,
    ranked: ranked.map(x => x.id),
    brand,
    communityName: community.name || 'Viora Community'
  };
}

export function designStyle(design) {
  return [
    '--ch-accent:' + design.accent,
    '--ch-soft:' + design.soft,
    '--ch-line:' + design.line,
    '--ch-brand:' + design.brand.accent,
    '--ch-brand-2:' + design.brand.accent2,
    '--ch-brand-3:' + design.brand.accent3,
    '--ch-brand-soft:' + design.brand.soft,
    '--ch-font:' + design.brand.font
  ].join(';');
}

export function designReason(design, channel) {
  if (design.source === 'ai') return 'Viora AI chose this design from the channel context.';
  if (design.source === 'manual') return 'Manual design chosen by an admin.';
  if (channel?.type === 'announcement') return 'Announcement channel: official layout selected.';
  if (design.matched?.length) return 'Viora read “' + design.matched[0] + '” in this channel.';
  return 'Viora read the channel name, topic and community context.';
}

