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
const fs2=require('node:fs');
const allow=fs2.readFileSync(require.resolve('./kr_voice.inc'),'utf8').split('for(const char* domain : {')[1].split('}) {')[0];
const domains=[...allow.matchAll(/"([^"]+)"/g)].map(m=>m[1]);
const urls=[
 'www.facebook.com/reel/123', 'kick.com/creator/videos/00000000-0000-0000-0000-000000000000',
 'rumble.com/v123-a-film.html','9gag.com/gag/ab123','www.douyin.com/video/123','www.nicovideo.jp/watch/sm123',
 'www.bilibili.tv/en/video/123','www.bitchute.com/video/clip123/','my.mail.ru/mail/artist/video/concert/123.html',
 'developer.apple.com/videos/play/wwdc2023/101/','www.imdb.com/video/vi123/','www.ign.com/videos/clip',
 'www.newgrounds.com/portal/view/123','egghead.io/lessons/example','www.jove.com/v/123/example',
 'olympics.com/en/video/title/','www.zdf.de/video/show-1/episode-2','www.reddit.com/r/example/comments/abc/title/',
 'odysee.com/@creator:3/video:a','streamable.com/abcde','weibo.com/123/abc','weverse.io/test/media/123-45',
 'www.artstation.com/artwork/abc','www.kickstarter.com/projects/creator/title','www.linkedin.com/posts/example-1',
 'twitter.com/example/status/123','www.instagram.com/reel/abc/','www.tiktok.com/@creator/video/123','t.me/public_test/123',
 'www.twitch.tv/creator/clip/Test','clips.twitch.tv/Test','www.twitch.tv/videos/123',
 'www.ted.com/talks/test','www.coursera.org/learn/math/lecture/abc/title','www.bilibili.com/video/BV123',
 'v.youku.com/v_show/id_ABCD=.html','coub.com/view/123','archive.org/details/sample','peertube.tv/w/abc','ok.ru/video/123',
 'www.dailymotion.com/video/xyz','vimeo.com/123','dzen.ru/video/watch/abc','rutube.ru/video/20c4bd8902fb1c12bc8427ccc87218dd/',
 'youtu.be/UF8uR6Z6KLc','vk.com/clip-23_56'
];
for(const route of urls){
 const expected='https://'+route;
 assert.equal(canonical(expected+'?utm_source=x&token=secret#private'),expected);
 assert(domains.some(d=>new URL(expected).hostname===d||new URL(expected).hostname.endsWith('.'+d)),route);
}
assert.equal(canonical('https://x.com/test/status/123/video/1'),'https://twitter.com/test/status/123');
assert.equal(canonical('https://vkvideo.ru/clip-1_2?access_key=test'),'https://vk.com/clip-1_2');
assert.equal(canonical('https://rutube.ru/shorts/20c4bd8902fb1c12bc8427ccc87218dd/'),'https://rutube.ru/video/20c4bd8902fb1c12bc8427ccc87218dd/');
for(const invalid of ['t.me/c/123/456','t.me/+private','x.com/messages/123','vk.com/im','kick.com/live','www.tiktok.com/@artist','instagram.com/direct/inbox','youtube.com/live/UF8uR6Z6KLcLong','www.facebook.com/groups/123/posts/456','www.linkedin.com/messaging/123'])
 assert.equal(canonical('https://'+invalid),'');
console.log('Extra permalink tests:',urls.length+13,'Native host entries:',domains.length);
