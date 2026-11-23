<?php
// Local stand-in for .htaccess when using PHP's built-in server (start.sh, start-public.sh).
// Only the files the studio needs are served: pages, the API, and static assets by type.
// Everything else (.git, README, scripts, settings, deploy and tools folders) is 404, which
// matters when the studio is shared publicly from this Mac.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
$path = '/' . ltrim(rawurldecode($path), '/');

if (preg_match('#^/notes/?$#', $path)) { readfile(__DIR__ . '/notes.html'); return true; }
if (preg_match('#^/messages/?$#', $path)) { readfile(__DIR__ . '/messages.html'); return true; }
if (preg_match('#^/import/?$#', $path)) { readfile(__DIR__ . '/import.html'); return true; }
if (preg_match('#^/overview/?$#', $path)) { readfile(__DIR__ . '/overview.html'); return true; }
if (preg_match('#^/team/?$#', $path)) { readfile(__DIR__ . '/team.html'); return true; }
if (preg_match('#^/assign/?$#', $path)) { readfile(__DIR__ . '/assign.html'); return true; }
if (preg_match('#^/bulk/?$#', $path)) { readfile(__DIR__ . '/bulk.html'); return true; }
if (preg_match('#^/library/?$#', $path)) { readfile(__DIR__ . '/library.html'); return true; }
if (preg_match('#^/api(/|$)#', $path)) { require __DIR__ . '/api/index.php'; return true; }

if (str_ends_with($path, '.webmanifest')) header('Content-Type: application/manifest+json');
if ($path === '/sw.js') header('Cache-Control: no-cache');
$blocked = str_contains($path, '..') || preg_match('#/\.#', $path)                 // dotfiles and folders (.git)
  || preg_match('#^/(tools|deploy|api|studio-data)(/|$)#', $path);
$static = preg_match('#\.(js|css|svg|png|jpg|jpeg|webp|ico|woff2?|xlsx|webmanifest)$#i', $path)
  || preg_match('#^/(index|notes|messages|import|overview|library|team|assign|bulk|offline)\.html$#', $path);
if ($path !== '/' && is_file(__DIR__ . $path)) {
  if (!$blocked && $static) return false;   // let the built-in server send the file
  http_response_code(404); header('Content-Type: text/plain'); echo 'Not found'; return true;
}
if ($blocked) { http_response_code(404); header('Content-Type: text/plain'); echo 'Not found'; return true; }
readfile(__DIR__ . '/index.html');
return true;
