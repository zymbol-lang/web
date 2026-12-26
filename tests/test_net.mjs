#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// `std/net` in the browser engines: the time limit of a request, and `net::request`.
//
//   node tests/test_net.mjs
//
// ZethyCLI G1, decided by the author on 2026-10-24: `net::get(url, headers,
// seconds)`, the same after the headers of `post` and `post_json`, and
// `net::head(url, seconds)` — and, for a request that gives none, the run's own,
// `net::timeout(seconds)`, which returns the one it replaces. `0` is no limit.
// Against a server that accepts and never answers, the program comes back
// within the limit with a soft `##Network` in the words of
// `zymbol_common::net`, and goes on to its next line; before, `fetch` waited past
// two minutes. A server that answers inside the limit still gives its body. The
// Rust engines are held to the same by `zymbol-cli/tests/cli_net_timeout.rs`.
//
// Plain Node, no npm dependency (web/ has no package.json — see CLAUDE.md).

import net from 'node:net';
import http from 'node:http';

const { runZymbol } = await import('../src/zymbol/zymbol.js');

let failures = 0;
function check(label, ok, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ' :: ' + detail}`);
  if (!ok) failures++;
}
function section(n) { console.log(`\n${n}`); }

async function run(src) {
  let out = '';
  const r = await runZymbol(src, async () => null, s => { out += s; }, null, 'test.zy');
  return { out: out.trim(), failed: !!(r && r.failed) };
}
const listen = server => new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server.address().port)));

// Accepts every connection and never answers.
const held = [];
const mute = net.createServer(sock => held.push(sock));
const mutePort = await listen(mute);
// Answers `hola` at once.
const quick = http.createServer((req, res) => res.end('hola'));
const quickPort = await listen(quick);

section('a mute server gives a soft ##Network within the limit');
let started = Date.now();
let r = await run(`<# std/net => net
r = net::get("http://127.0.0.1:${mutePort}/", [], 1)
>> r$! " " r ¶
p = net::post_json("http://127.0.0.1:${mutePort}/", "[]", [("x-a", "b")], 0.5)
>> p$! " " p ¶
>> net::head("http://127.0.0.1:${mutePort}/", 1) ¶
>> "sigue" ¶
`);
const took = (Date.now() - started) / 1000;
check('get gives the timeout as a value', r.out.includes('#1 ##Network(timeout: no answer within 1 s)'), r.out);
check('post_json, after its headers', r.out.includes('#1 ##Network(timeout: no answer within 0.5 s)'), r.out);
check('head is #0, and the program goes on', r.out.includes('#0\nsigue') && !r.failed, r.out);
check('it came back within the limits', took < 12, `${took} s`);

section('a server inside the limit still answers');
r = await run(`<# std/net => net
>> net::get("http://127.0.0.1:${quickPort}/", [], 5) ¶
>> net::head("http://127.0.0.1:${quickPort}/", 5) ¶
>> net::get("http://127.0.0.1:${quickPort}/") ¶
`);
check('the body, #1, and the body without a limit', r.out === 'hola\n#1\nhola', r.out);

section('the run\'s own limit, and a call that overrides it');
started = Date.now();
r = await run(`<# std/net => net
>> net::timeout(1) ¶
>> net::get("http://127.0.0.1:${mutePort}/") ¶
>> net::get("http://127.0.0.1:${quickPort}/", [], 0) ¶
>> net::head("http://127.0.0.1:${mutePort}/") ¶
>> net::timeout(2.5) " " net::timeout(0) " " net::timeout(0) ¶
`);
check('timeout hands back what it replaced, and every request without its own takes it',
      r.out === '0\n##Network(timeout: no answer within 1 s)\nhola\n#0\n1 2.5 0', r.out);
check('it came back within the limit', (Date.now() - started) / 1000 < 10, '');
r = await run(`<# std/net => net\n>> net::timeout(0) ¶\n`);
check('a run starts without a limit, whatever the run before set', r.out === '0', r.out);

section('a limit that is not a number of seconds, 0 or more, is refused');
for (const v of ['-1', '"5"', '#1']) {
  r = await run(`<# std/net => net\nr = net::get("http://127.0.0.1:${quickPort}/", [], ${v})\n>> r ¶\n`);
  check(`${v} is refused`, r.failed && r.out.includes('net::get: the time limit must be a number of seconds, 0 or more'), r.out);
}
r = await run(`<# std/net => net\n>> net::timeout(-2) ¶\n`);
check('timeout(-2) is refused', r.failed && r.out.includes('net::timeout: the time limit must be a number of seconds, 0 or more'), r.out);

// net::request, and what net::get says of a failure: the same program and the
// same answers as `zymbol-cli/tests/cli_net_request.rs`, in both engines.
const { runZymbolVM } = await import('../src/zymbol/zymbol_vm.js');
async function runVm(src) {
  let out = '';
  const r = await runZymbolVM(src, async () => null, s => { out += s; }, null, 'test.zy');
  return { out: out.trim(), failed: !!(r && r.failed) };
}
const all = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
const answers = http.createServer((req, res) => {
  const came = [];
  req.on('data', d => came.push(d));
  req.on('end', () => {
    const two = { 'X-Two': ['a', 'b'] };
    if (req.url === '/bin') res.writeHead(200, two).end(all);
    else if (req.url === '/big') res.writeHead(200, two).end('a'.repeat(12000000));
    else if (req.url === '/no') res.writeHead(404, two).end('no está');
    else if (req.url === '/go') res.writeHead(302, { Location: '/no' }).end();
    else if (/^\/30[27]$/.test(req.url)) {
      res.writeHead(+req.url.slice(1), { Location: Buffer.from('/dónde está').toString('latin1') }).end();
    }
    else res.writeHead(200, two).end(Buffer.concat(
      [Buffer.from(`${req.method} ${req.url} ${req.headers['content-type'] ?? 'none'} `), ...came]));
  });
});
const answersPort = await listen(answers);
const u = `u = "http://127.0.0.1:${answersPort}"\n`;
for (const [engine, go] of [['zymbol.js', run], ['zymbol_vm.js', runVm]]) {
  section(`net::request in ${engine}`);
  r = await go(`<# std/net => net\n${u}show(r) { >> r.status " " r.headers["x-two"] " [" r.body "]" ¶ }
show(net::request("GET", "{u}/a"))
show(net::request("PUT", "{u}/a", [], "ñ"))
show(net::request("PATCH", "{u}/a", [("content-type", "application/json")], "1", 5))
show(net::request("DELETE", "{u}/a"))
show(net::request("HEAD", "{u}/a"))
show(net::request("GET", "{u}/no"))
show(net::request("GET", "{u}/go"))
show(net::request("GET", "{u}/bin"))
`);
  check('any answer is an answer', r.out === [
    '200 a, b [GET /a none ]', '200 a, b [PUT /a text/plain ñ]', '200 a, b [PATCH /a application/json 1]',
    '200 a, b [DELETE /a none ]', '200 a, b []', '404 a, b [no está]', '404 a, b [no está]',
    '200 a, b [##IO(net::request: the body is not UTF-8 after 128 valid bytes)]'].join('\n'), r.out);
  r = await go(`<# std/net => net\n${u}all = net::request_bytes("GET", "{u}/bin").body
>> all$# " " (all[1] == '\\0') " " (all[256] == 'ÿ') ¶
r = net::request_bytes("POST", "{u}/b", [], "Aÿ")
>> r.body ¶
`);
  check('bytes go and come as they are', r.out === '256 #1 #1\nPOST /b application/octet-stream Aÿ', r.out);
  r = await go(`<# std/net => net\n${u}>> net::get("{u}/no") ¶
>> net::get("{u}/bin") ¶
>> net::get("{u}/big")$# ¶
>> net::head("{u}/no") net::head("{u}/a") ¶
>> net::post("{u}/p", "ñ") ¶
>> net::post_json("{u}/p", "1") ¶
>> net::request("GET", "http://127.0.0.1:1/")$! ¶
`);
  check('get gives a body or a failure', r.out === ['##Network(http status: 404)',
    '##Network(net::get: the body is not UTF-8 after 128 valid bytes)', '12000000', '#0#1',
    'POST /p text/plain ñ', 'POST /p application/json 1', '#1'].join('\n'), r.out);
  // GLB-170: the Rust engines sent it as it was written. The rule is tested there
  // address by address, against what `new URL` gives here.
  r = await go(`<# std/net => net\n${u}@ path:["/नमस्ते", "/a b", "/x?q=ñ&r=1", "/%C3%A9", "/x#é"] { >> net::get((u path)) ¶ }
>> net::request("PUT", "{u}/café", [], "1").body ¶
>> net::head("{u}/a b") ¶
>> net::get("{u}/a\\nb")$! ¶
`);
  check('an address in any script arrives', r.out === ['GET /%E0%A4%A8%E0%A4%AE%E0%A4%B8%E0%A5%8D%E0%A4%A4%E0%A5%87 none ',
    'GET /a%20b none ', 'GET /x?q=%C3%B1&r=1 none ', 'GET /%C3%A9 none ', 'GET /x none ',
    'PUT /caf%C3%A9 text/plain 1', '#1', '#1'].join('\n'), r.out);
  // GLB-171: and the machine's name. This is 127.0.0.1, so no resolver has to know it.
  r = await go(`<# std/net => net
>> net::get("http://１２７。０。０。１:${answersPort}/名") ¶
>> net::request("PUT", "http://１２７.０.０.１:${answersPort}/a", [], "1").body ¶
>> net::head("http://１２７。０。０。１:${answersPort}/a") ¶
>> net::get("http://a／b.example/")$! ¶
`);
  const m = r.out;
  // GLB-172: the Rust engines made a GET of the DELETE, and failed at the 307.
  r = await go(`<# std/net => net\n${u}>> net::request("DELETE", "{u}/302", [], "x").body ¶
>> net::request("POST", "{u}/302", [], "x").body ¶
>> net::post("{u}/307", "x") ¶
`);
  check('a redirection is followed', r.out === ['DELETE /d%C3%B3nde%20est%C3%A1 text/plain x',
    'GET /d%C3%B3nde%20est%C3%A1 none ', 'POST /d%C3%B3nde%20est%C3%A1 text/plain x'].join('\n'), r.out);
  check('a machine named in any script is reached', m === ['GET /%E5%90%8D none ',
    'PUT /a text/plain 1', '#1', '#1'].join('\n'), m);
}
answers.close();

for (const s of held) s.destroy();
mute.close();
quick.close();
console.log(failures === 0 ? '\nAll net tests passed' : `\n${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
