# File audio uji

Nada sinus pendek (44,1 kHz mono, 128 kbps CBR) untuk menguji penggabung MP3 (`src/app/lib/mp3.ts`)
dan pemutar di E2E. Dibuat dengan ffmpeg:

```bash
ffmpeg -f lavfi -i "sine=frequency=440:duration=0.4" -ar 44100 -ac 1 -c:a libmp3lame -b:a 128k -metadata title="A" -id3v2_version 3 -write_id3v1 1 tone-a.mp3
ffmpeg -f lavfi -i "sine=frequency=660:duration=0.5" -ar 44100 -ac 1 -c:a libmp3lame -b:a 128k -id3v2_version 0 -write_xing 1 tone-b.mp3
ffmpeg -f lavfi -i "sine=frequency=880:duration=0.3" -ar 44100 -ac 1 -c:a libmp3lame -b:a 128k -id3v2_version 4 -write_xing 0 tone-c.mp3
```

- `tone-a.mp3`: tag ID3v2 + ID3v1 + frame Xing/Info, 17 frame audio.
- `tone-b.mp3`: frame Xing/Info tanpa ID3, 21 frame audio.
- `tone-c.mp3`: ID3v2.4 tanpa Xing, 13 frame audio.
