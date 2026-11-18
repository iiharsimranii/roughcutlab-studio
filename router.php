<?php
// Local stand-in for .htaccess when using PHP's built-in server.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/notes/?$#', $path)) { readfile(__DIR__ . '/notes.html'); return true; }
if (preg_match('#^/messages/?$#', $path)) { readfile(__DIR__ . '/messages.html'); return true; }
if (preg_match('#^/import/?$#', $path)) { readfile(__DIR__ . '/import.html'); return true; }
if (preg_match('#^/overview/?$#', $path)) { readfile(__DIR__ . '/overview.html'); return true; }
if (preg_match('#^/tools/#', $path)) { http_response_code(404); return true; }
if (preg_match('#^/api(/|$)#', $path)) { require __DIR__ . '/api/index.php'; return true; }
if ($path !== '/' && is_file(__DIR__ . $path) && !str_starts_with($path, '/api')) return false;
readfile(__DIR__ . '/index.html');
return true;
