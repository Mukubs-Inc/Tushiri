const playButton = document.getElementById('playButton');
const progress = document.getElementById('progress');
const elapsed = document.getElementById('elapsed');
const duration = document.getElementById('duration');
const likeButton = document.getElementById('likeButton');
const shuffleButton = document.getElementById('shuffleButton');
const repeatButton = document.getElementById('repeatButton');
const previousButton = document.getElementById('previousButton');
const nextButton = document.getElementById('nextButton');
const uploadInput = document.getElementById('audioUpload');
const uploadLabel = document.getElementById('uploadLabel');
const audioPlayer = document.getElementById('audioPlayer');
const title = document.querySelector('.track-details h1');
const artist = document.querySelector('.artist');
const playerMessage = document.getElementById('playerMessage');
const nextTitle = document.getElementById('nextTitle');
const nextArtist = document.getElementById('nextArtist');
const authButton = document.getElementById('authButton');
const authDialog = document.getElementById('authDialog');
const authForm = document.getElementById('authForm');
const authMessage = document.getElementById('authMessage');
const skinButton = document.getElementById('skinButton');
const skinDialog = document.getElementById('skinDialog');
const episodeList = document.getElementById('episodeList');
const librarySearch = document.getElementById('librarySearch');
const libraryCount = document.getElementById('libraryCount');
const libraryView = document.getElementById('libraryView');
const radioApp = document.querySelector('.radio-app');
const radioNav = document.getElementById('radioNav');
const libraryNav = document.getElementById('libraryNav');
const episodeDialog = document.getElementById('episodeDialog');
const episodeForm = document.getElementById('episodeForm');
const episodeDialogTitle = document.getElementById('episodeDialogTitle');
const episodeFormHint = document.getElementById('episodeFormHint');
const episodeTitleInput = document.getElementById('episodeTitle');
const episodeArtistInput = document.getElementById('episodeArtist');
const episodeMessage = document.getElementById('episodeMessage');
const saveEpisodeButton = document.getElementById('saveEpisode');

const config = window.MAGAMBA_SUPABASE_CONFIG;
const supabaseClient = config && window.supabase
  ? window.supabase.createClient(config.url, config.publishableKey)
  : null;
const tracks = [];
const MAX_FILE_SIZE = 5 * 1024 * 1024 * 1024;
const SUPPORTED_AUDIO_EXTENSIONS = new Set([
  '3g2', '3gp', 'aac', 'aif', 'aiff', 'amr', 'flac', 'm4a', 'm4b',
  'm4p', 'mp3', 'mp4', 'oga', 'ogg', 'opus', 'wav', 'wave', 'weba',
  'webm', 'wma'
]);
let currentTrack = -1;
let isPlaying = false;
let isShuffling = false;
let isRepeating = false;
let isStationAdmin = false;
let currentSession = null;
let editingEpisodeId = null;
let metadataResolver = null;

function setSkin(skin, save = false) {
  const selectedSkin = skin === 'retro' ? 'retro' : 'midnight';
  document.body.classList.toggle('theme-retro', selectedSkin === 'retro');
  document.querySelectorAll('[data-skin-value]').forEach(option => {
    option.setAttribute('aria-pressed', String(option.dataset.skinValue === selectedSkin));
  });

  if (save) {
    try {
      localStorage.setItem('magambaFmSkin', selectedSkin);
    } catch (error) {
      playerMessage.textContent = `Skin changed for this visit, but the preference could not be saved: ${error.message}`;
    }
  }
}

let savedSkin = 'midnight';
try {
  savedSkin = localStorage.getItem('magambaFmSkin') || 'midnight';
} catch (error) {
  playerMessage.textContent = `Could not load the saved appearance preference: ${error.message}`;
}
setSkin(savedSkin);

function formatTime(value) {
  if (!Number.isFinite(value)) return '0:00';
  const minutes = Math.floor(value / 60);
  const remainder = Math.floor(value % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}

function updateProgress() {
  const total = audioPlayer.duration;
  const current = Number.isFinite(audioPlayer.currentTime) ? audioPlayer.currentTime : 0;
  const percent = Number.isFinite(total) && total > 0 ? (current / total) * 100 : 0;

  progress.value = String(percent);
  progress.style.setProperty('--value', `${percent}%`);
  progress.disabled = !Number.isFinite(total) || total <= 0;
  elapsed.textContent = formatTime(current);
  duration.textContent = formatTime(total);
}

function updateQueuePreview() {
  const upcoming = tracks.length > 1 ? tracks[(currentTrack + 1) % tracks.length] : null;
  nextTitle.textContent = upcoming ? upcoming.title : 'Your station';
  nextArtist.textContent = upcoming ? upcoming.artist : 'No other episodes in the queue';
}

function showView(view) {
  const isLibrary = view === 'library';
  radioApp.classList.toggle('library-mode', isLibrary);
  libraryView.hidden = !isLibrary;
  radioNav.classList.toggle('active', !isLibrary);
  libraryNav.classList.toggle('active', isLibrary);
  radioNav.setAttribute('aria-pressed', String(!isLibrary));
  libraryNav.setAttribute('aria-pressed', String(isLibrary));
  if (isLibrary) librarySearch.focus();
}

function renderLibrary() {
  const query = librarySearch.value.trim().toLocaleLowerCase();
  const filteredTracks = tracks
    .map((track, index) => ({ track, index }))
    .filter(({ track }) => `${track.title} ${track.artist}`.toLocaleLowerCase().includes(query));

  episodeList.replaceChildren();
  libraryCount.textContent = query
    ? `${filteredTracks.length} of ${tracks.length} ${tracks.length === 1 ? 'episode' : 'episodes'}`
    : `${tracks.length} ${tracks.length === 1 ? 'episode' : 'episodes'}`;

  if (filteredTracks.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'library-empty';
    empty.textContent = tracks.length === 0
      ? 'No episodes yet. Published Magamba FM episodes will appear here.'
      : 'No episodes match your search.';
    episodeList.append(empty);
    return;
  }

  filteredTracks.forEach(({ track, index }) => {
    const row = document.createElement('article');
    row.className = 'episode-row';
    if (index === currentTrack) row.classList.add('episode-current');

    const play = document.createElement('button');
    play.className = 'episode-play';
    play.type = 'button';
    play.setAttribute('aria-label', `Play ${track.title} by ${track.artist}`);

    const art = document.createElement('span');
    art.className = 'episode-art';
    art.setAttribute('aria-hidden', 'true');
    art.textContent = index === currentTrack && isPlaying ? '♫' : '▶';

    const copy = document.createElement('span');
    copy.className = 'episode-copy';
    const trackTitle = document.createElement('strong');
    trackTitle.textContent = track.title;
    const trackArtist = document.createElement('span');
    trackArtist.textContent = track.artist;
    copy.append(trackTitle, trackArtist);
    play.append(art, copy);
    play.addEventListener('click', () => {
      selectTrack(index);
      showView('radio');
    });
    row.append(play);

    if (isStationAdmin) {
      const edit = document.createElement('button');
      edit.className = 'episode-edit';
      edit.type = 'button';
      edit.textContent = 'Edit';
      edit.setAttribute('aria-label', `Edit ${track.title}`);
      edit.addEventListener('click', () => openEditDialog(track));
      row.append(edit);
    }

    episodeList.append(row);
  });
}

function setPlaying(nextState) {
  isPlaying = nextState;
  playButton.classList.toggle('playing', !isPlaying);
  playButton.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
  playButton.disabled = currentTrack < 0;
  renderLibrary();
}

function toTrack(episode) {
  const { data } = supabaseClient.storage
    .from('magamba-episodes')
    .getPublicUrl(episode.storage_path);
  return {
    id: episode.id,
    title: episode.title,
    artist: episode.artist,
    storagePath: episode.storage_path,
    url: data.publicUrl
  };
}

function getAudioContentType(file) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  const standardTypes = {
    '3g2': 'audio/3gpp2',
    '3gp': 'audio/3gpp',
    aac: 'audio/aac',
    aif: 'audio/aiff',
    aiff: 'audio/aiff',
    amr: 'audio/amr',
    flac: 'audio/flac',
    m4a: 'audio/mp4',
    m4b: 'audio/mp4',
    m4p: 'audio/mp4',
    mp3: 'audio/mpeg',
    mp4: 'audio/mp4',
    oga: 'audio/ogg',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    wav: 'audio/wav',
    wave: 'audio/wav',
    weba: 'audio/webm',
    webm: 'audio/webm',
    wma: 'audio/x-ms-wma'
  };
  return standardTypes[extension] || file.type;
}

function isAudioFile(file) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  return file.type.startsWith('audio/') || SUPPORTED_AUDIO_EXTENSIONS.has(extension);
}

function requestEpisodeMetadata(defaultTitle, defaultArtist) {
  editingEpisodeId = null;
  episodeDialogTitle.textContent = 'Publish an episode';
  episodeFormHint.textContent = 'Add listener-friendly details for this episode.';
  episodeTitleInput.value = defaultTitle;
  episodeArtistInput.value = defaultArtist;
  episodeMessage.textContent = '';
  saveEpisodeButton.textContent = 'Continue to upload';
  return new Promise(resolve => {
    metadataResolver = resolve;
    episodeDialog.showModal();
    episodeTitleInput.focus();
  });
}

async function loadEpisodes() {
  const { data, error } = await supabaseClient
    .from('episodes')
    .select('id, title, artist, storage_path')
    .eq('published', true)
    .order('created_at', { ascending: false });

  if (error) {
    playerMessage.textContent = `Could not load station episodes: ${error.message}`;
    renderLibrary();
    return;
  }

  tracks.splice(0, tracks.length, ...data.map(toTrack));
  renderLibrary();
  if (tracks.length === 0) {
    currentTrack = -1;
    title.textContent = 'No episodes yet';
    artist.textContent = 'Check back for new Magamba FM episodes';
    audioPlayer.removeAttribute('src');
    audioPlayer.load();
    setPlaying(false);
    playerMessage.textContent = 'No episodes have been published yet.';
  } else {
    selectTrack(0, false);
    playerMessage.textContent = 'Choose an episode and press play.';
  }
  updateQueuePreview();
}

async function updateAuthState(session) {
  currentSession = session;
  isStationAdmin = false;
  uploadLabel.hidden = true;
  renderLibrary();

  if (!session) {
    authButton.textContent = 'Sign in';
    authButton.setAttribute('aria-label', 'Admin sign in');
    if (supabaseClient) await loadEpisodes();
    return;
  }

  authButton.textContent = 'Sign out';
  authButton.setAttribute('aria-label', 'Admin sign out');
  const { data, error } = await supabaseClient.rpc('is_station_admin');
  if (error) {
    authMessage.textContent = `Could not verify admin access: ${error.message}`;
    return;
  }

  isStationAdmin = data === true;
  uploadLabel.hidden = !isStationAdmin;
  renderLibrary();
  if (isStationAdmin) {
    authDialog.close();
    authMessage.textContent = '';
    playerMessage.textContent = 'Admin mode: choose an audio file to publish it for listeners.';
  } else {
    authMessage.textContent = 'This account does not have station admin access.';
    playerMessage.textContent = 'Signed in, but this account cannot publish episodes.';
  }
}

async function playCurrentTrack() {
  if (currentTrack < 0) {
    playerMessage.textContent = 'There are no episodes to play yet.';
    return;
  }

  try {
    await audioPlayer.play();
    setPlaying(true);
    playerMessage.textContent = 'Now playing Magamba FM.';
  } catch (error) {
    setPlaying(false);
    playerMessage.textContent = error.name === 'NotSupportedError'
      ? 'This audio format is not supported by your browser. Use MP3 or AAC audio.'
      : `Could not play this episode: ${error.message}`;
  }
}

function selectTrack(index, autoplay = true) {
  if (tracks.length === 0) return;
  currentTrack = (index + tracks.length) % tracks.length;
  const track = tracks[currentTrack];
  title.textContent = track.title;
  artist.textContent = track.artist;
  audioPlayer.src = track.url;
  audioPlayer.load();
  updateQueuePreview();
  updateProgress();
  if (autoplay) {
    playCurrentTrack();
  } else {
    setPlaying(false);
  }
}

playButton.addEventListener('click', () => {
  if (currentTrack < 0) {
    playerMessage.textContent = 'No episodes are available to play yet.';
  } else if (audioPlayer.paused) {
    playCurrentTrack();
  } else {
    audioPlayer.pause();
    setPlaying(false);
  }
});

progress.addEventListener('input', () => {
  if (Number.isFinite(audioPlayer.duration)) {
    audioPlayer.currentTime = (Number(progress.value) / 100) * audioPlayer.duration;
    updateProgress();
  }
});

audioPlayer.addEventListener('timeupdate', updateProgress);
audioPlayer.addEventListener('loadedmetadata', updateProgress);
audioPlayer.addEventListener('play', () => setPlaying(true));
audioPlayer.addEventListener('pause', () => setPlaying(false));
audioPlayer.addEventListener('ended', () => {
  if (isRepeating) return;
  if (tracks.length > 1) {
    selectTrack(currentTrack + 1);
  } else {
    setPlaying(false);
  }
});
audioPlayer.addEventListener('error', () => {
  if (currentTrack >= 0) {
    setPlaying(false);
    playerMessage.textContent = audioPlayer.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
      ? 'This audio format is not supported by your browser. Use MP3 or AAC audio.'
      : 'This episode could not be loaded. Please try again later.';
  }
});

uploadInput.addEventListener('change', async () => {
  const file = uploadInput.files?.[0];
  uploadInput.value = '';
  if (!file) return;
  if (!isStationAdmin) {
    playerMessage.textContent = 'Sign in with an authorized station admin account to upload.';
    return;
  }
  if (!isAudioFile(file)) {
    playerMessage.textContent = 'Choose a supported audio file (MP3, M4A, AAC, WAV, FLAC, OGG, OPUS, AIFF, AMR, WebM, or WMA).';
    return;
  }
  if (file.size > MAX_FILE_SIZE) {
    playerMessage.textContent = 'This file is over the 5 GB upload limit.';
    return;
  }
  if (!window.tus?.Upload) {
    playerMessage.textContent = 'The resumable upload library did not load. Refresh the page and try again.';
    return;
  }

  const defaultTitle = file.name.replace(/\.[^.]+$/, '') || file.name;
  const metadata = await requestEpisodeMetadata(defaultTitle, 'Magamba FM');
  if (!metadata) return;

  const fileName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-');
  const contentType = getAudioContentType(file);
  const storagePath = `${crypto.randomUUID()}-${fileName}`;
  const episodeTitle = metadata.title;
  playerMessage.textContent = 'Preparing resumable upload… keep this page open until it finishes.';

  const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
  if (sessionError || !sessionData.session) {
    playerMessage.textContent = `Could not start upload: ${sessionError?.message || 'Your admin session expired. Sign in again.'}`;
    return;
  }

  const uploadError = await new Promise(resolve => {
    const upload = new window.tus.Upload(file, {
      endpoint: `${config.url}/storage/v1/upload/resumable`,
      chunkSize: 6 * 1024 * 1024,
      retryDelays: [0, 1000, 3000, 5000],
      headers: {
        authorization: `Bearer ${sessionData.session.access_token}`,
        apikey: config.publishableKey
      },
      metadata: {
        bucketName: 'magamba-episodes',
        objectName: storagePath,
        contentType: contentType || 'application/octet-stream',
        cacheControl: '3600'
      },
      onError: error => resolve(error),
      onProgress: (bytesUploaded, bytesTotal) => {
        const percent = Math.floor((bytesUploaded / bytesTotal) * 100);
        const uploaded = (bytesUploaded / (1024 * 1024)).toFixed(1);
        const total = (bytesTotal / (1024 * 1024)).toFixed(1);
        playerMessage.textContent = `Uploading episode… ${percent}% (${uploaded} of ${total} MB)`;
      },
      onSuccess: () => resolve(null)
    });
    upload.start();
  });

  if (uploadError) {
    playerMessage.textContent = `Upload failed: ${uploadError.message}`;
    return;
  }

  const { data: episode, error: insertError } = await supabaseClient
    .from('episodes')
    .insert({
      title: episodeTitle,
      artist: metadata.artist,
      storage_path: storagePath,
      published: true
    })
    .select('id, title, artist, storage_path')
    .single();

  if (insertError) {
    const { error: cleanupError } = await supabaseClient.storage
      .from('magamba-episodes')
      .remove([storagePath]);
    playerMessage.textContent = cleanupError
      ? `Episode details could not be saved (${insertError.message}); the uploaded file also needs cleanup (${cleanupError.message}).`
      : `Episode details could not be saved: ${insertError.message}. The uploaded file was removed.`;
    return;
  }

  tracks.unshift(toTrack(episode));
  selectTrack(0);
  renderLibrary();
  playerMessage.textContent = 'Episode uploaded and published for listeners.';
});

function openEditDialog(track) {
  editingEpisodeId = track.id;
  episodeDialogTitle.textContent = 'Edit episode details';
  episodeFormHint.textContent = 'Update the title and artist or host shown to listeners.';
  episodeTitleInput.value = track.title;
  episodeArtistInput.value = track.artist;
  episodeMessage.textContent = '';
  saveEpisodeButton.textContent = 'Save changes';
  episodeDialog.showModal();
  episodeTitleInput.focus();
}

episodeForm.addEventListener('submit', async event => {
  event.preventDefault();
  const metadata = {
    title: episodeTitleInput.value.trim(),
    artist: episodeArtistInput.value.trim()
  };
  if (!metadata.title || !metadata.artist) {
    episodeMessage.textContent = 'Enter both an episode title and an artist or host.';
    return;
  }

  if (editingEpisodeId) {
    const episodeId = editingEpisodeId;
    saveEpisodeButton.disabled = true;
    episodeMessage.textContent = 'Saving episode details…';
    const { data: episode, error } = await supabaseClient
      .from('episodes')
      .update(metadata)
      .eq('id', episodeId)
      .select('id, title, artist, storage_path')
      .single();
    saveEpisodeButton.disabled = false;
    if (error) {
      episodeMessage.textContent = `Could not update episode: ${error.message}`;
      return;
    }

    const updatedTrack = toTrack(episode);
    const trackIndex = tracks.findIndex(track => track.id === episodeId);
    if (trackIndex < 0) {
      episodeMessage.textContent = 'The episode was updated, but it is no longer in this list. Refresh to reload it.';
      return;
    }
    tracks[trackIndex] = updatedTrack;
    if (trackIndex === currentTrack) {
      title.textContent = updatedTrack.title;
      artist.textContent = updatedTrack.artist;
    }
    updateQueuePreview();
    renderLibrary();
    editingEpisodeId = null;
    episodeDialog.close();
    playerMessage.textContent = 'Episode details updated.';
    return;
  }

  const resolveMetadata = metadataResolver;
  metadataResolver = null;
  if (resolveMetadata) {
    episodeDialog.close();
    resolveMetadata(metadata);
  }
});

document.getElementById('cancelEpisode').addEventListener('click', () => {
  editingEpisodeId = null;
  episodeDialog.close();
  if (metadataResolver) {
    const resolveMetadata = metadataResolver;
    metadataResolver = null;
    resolveMetadata(null);
  }
});

episodeDialog.addEventListener('cancel', () => {
  editingEpisodeId = null;
  if (metadataResolver) {
    const resolveMetadata = metadataResolver;
    metadataResolver = null;
    resolveMetadata(null);
  }
});

likeButton.addEventListener('click', () => {
  likeButton.classList.toggle('liked');
  likeButton.textContent = likeButton.classList.contains('liked') ? '♥' : '♡';
});

shuffleButton.addEventListener('click', () => {
  isShuffling = !isShuffling;
  shuffleButton.classList.toggle('active', isShuffling);
  shuffleButton.setAttribute('aria-pressed', String(isShuffling));
});

repeatButton.addEventListener('click', () => {
  isRepeating = !isRepeating;
  audioPlayer.loop = isRepeating;
  repeatButton.classList.toggle('active', isRepeating);
  repeatButton.setAttribute('aria-pressed', String(isRepeating));
});

function changeTrack(direction) {
  if (tracks.length === 0) {
    playerMessage.textContent = 'There are no episodes to change to yet.';
    return;
  }
  const nextIndex = isShuffling && tracks.length > 1
    ? (currentTrack + 1 + Math.floor(Math.random() * (tracks.length - 1))) % tracks.length
    : currentTrack + direction;
  selectTrack(nextIndex);
}

previousButton.addEventListener('click', () => changeTrack(-1));
nextButton.addEventListener('click', () => changeTrack(1));

authButton.addEventListener('click', async () => {
  if (currentSession) {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
      playerMessage.textContent = `Could not sign out: ${error.message}`;
      return;
    }
    await updateAuthState(null);
  } else {
    authMessage.textContent = '';
    authDialog.showModal();
  }
});

authForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!supabaseClient) return;
  const formData = new FormData(authForm);
  const email = String(formData.get('email') || '');
  const password = String(formData.get('password') || '');
  authMessage.textContent = 'Signing in…';

  const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    authMessage.textContent = `Sign-in failed: ${error.message}`;
    return;
  }
  await updateAuthState(data.session);
});

document.getElementById('closeAuth').addEventListener('click', () => authDialog.close());

skinButton.addEventListener('click', () => skinDialog.showModal());
document.getElementById('closeSkin').addEventListener('click', () => skinDialog.close());
document.querySelectorAll('[data-skin-value]').forEach(option => {
  option.addEventListener('click', () => setSkin(option.dataset.skinValue, true));
});

if (!supabaseClient) {
  playerMessage.textContent = 'Station connection is not configured. Check the Supabase project settings.';
  authButton.disabled = true;
} else {
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => updateAuthState(session), 0);
  });
  supabaseClient.auth.getSession().then(({ data, error }) => {
    if (error) {
      playerMessage.textContent = `Could not check sign-in status: ${error.message}`;
      return;
    }
    updateAuthState(data.session);
  });
}

radioNav.addEventListener('click', () => showView('radio'));
libraryNav.addEventListener('click', () => showView('library'));
librarySearch.addEventListener('input', renderLibrary);
