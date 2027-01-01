const fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(require.resolve('./kr_voice.js'),'utf8');
const canonical=Function(src.slice(src.indexOf('function canonical'),src.indexOf('const choose='))+';return canonical')();
for(const [raw,expected] of [
 ['https://www.youtube.com/watch?v=UF8uR6Z6KLc&list=private&t=5','https://youtu.be/UF8uR6Z6KLc'],
 ['https://youtube.com/shorts/UF8uR6Z6KLc?si=test','https://youtu.be/UF8uR6Z6KLc'],
 ['https://vkvideo.ru/video-10_23?access_key=example','https://vk.com/video-10_23'],
 ['https://vk.com/feed?z=video-1_2%2Fprivate','https://vk.com/video-1_2'],
 ['https://rutube.ru/video/20c4bd8902fb1c12bc8427ccc87218dd/?t=15','https://rutube.ru/video/20c4bd8902fb1c12bc8427ccc87218dd/'],
 ['https://dzen.ru/video/watch/abCDE1?key=test','https://dzen.ru/video/watch/abCDE1'],
 ['https://www.twitch.tv/videos/1234?t=1','https://www.twitch.tv/videos/1234'],
 ['https://www.twitch.tv/streamer',''],['https://youtube.com.evil.com/watch?v=UF8uR6Z6KLc',''],
 ['file:///D:/private.mp4',''],['https://user:secret@youtube.com/watch?v=UF8uR6Z6KLc',''],
 ['https://localhost:8080/movie.mp4',''],['http://youtu.be/UF8uR6Z6KLc',''],
 ['https://www.youtube.com/watch?v=bad',''],['https://player.vimeo.com/video/123?token=private','https://vimeo.com/123']
])assert.equal(canonical(raw),expected,raw);
console.log('15 public route / privacy checks passed');
