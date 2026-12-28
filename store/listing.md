# Chrome Web Store

File: `dist/lipsink-extension.zip` (`npm run zip`). Pictures: `1-main.png`, `2-measure.png` (1280×800). Category: Accessibility or Entertainment. Languages: English, French.

**Name**: LipSink

**Summary**: from `_locales` (`description`).

**Description (English)**

Bluetooth speakers and headphones play sound late, so lips and voices don't match. LipSink measures the lag with your microphone, then delays the picture by the same amount.

• Measures the delay for you: 8 beeps on your computer, 8 on your speaker, done.
• Remembers one delay per audio output, and turns on and off with it.
• Works on YouTube right away, and on other sites when you allow them one by one.
• Plays your own video files, with subtitles.
• Sound is never touched. Clicks and player buttons keep working.
• Free and open source: https://github.com/nlarch/lipsink

What it can't do: protected video (Netflix, Disney+, Prime Video), video calls and games.

Privacy: no account, no analytics, no network request. The microphone is used only while measuring, and nothing is recorded.

**Description (français)**

Les enceintes et casques Bluetooth jouent le son en retard : les lèvres et les voix ne collent plus. LipSink mesure ce retard avec ton micro, puis retarde l'image d'autant.

• Mesure automatique : 8 petits sons sur l'ordinateur, 8 sur l'enceinte, c'est réglé.
• Retient un retard par sortie audio, et s'active ou se coupe avec elle.
• Marche tout de suite sur YouTube, et sur les autres sites que tu autorises un par un.
• Lit tes propres fichiers vidéo, avec sous-titres.
• Le son n'est jamais modifié. Les clics et les boutons du lecteur marchent toujours.
• Gratuit et open source : https://github.com/nlarch/lipsink

Ce qu'il ne sait pas faire : vidéos protégées (Netflix, Disney+, Prime Video), appels vidéo et jeux.

Vie privée : pas de compte, pas de statistiques, aucune requête réseau. Le micro ne sert que pendant la mesure, et rien n'est enregistré.

**Single purpose**: delay the picture of web videos to match late Bluetooth sound.

**Permissions**
- `storage`: keeps the delay of each audio output.
- `offscreen`: a hidden page reads the name of the current audio output, to turn the delay on or off.
- `scripting`, `activeTab`: run on the sites the user turns on, and show their name in the popup.
- YouTube access: draws the delayed picture over the video.
- Optional access to other sites: asked one site at a time, from the popup.
- Microphone (asked by the page, not the manifest): hears the test beeps, and lets Chrome reveal device names.

**Data**: none collected. **Remote code**: none. **Privacy policy**: https://github.com/nlarch/lipsink#privacy
