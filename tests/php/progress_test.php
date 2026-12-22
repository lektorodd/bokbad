<?php
// Tests for the progress helpers in api/utils/response.php. No database needed.
// Run with: npm run test:php
require_once __DIR__ . '/../../api/utils/response.php';

$failed = 0;
function check($name, $actual, $expected) {
    global $failed;
    if ($actual === $expected) {
        echo "ok    $name\n";
        return;
    }
    $failed++;
    echo "FAIL  $name: expected " . json_encode($expected) . ', got ' . json_encode($actual) . "\n";
}

function session($bookId, $date, $page) {
    return ['book_id' => $bookId, 'session_date' => $date, 'pages_read' => $page];
}

check('audiobook: moving forward', resolveAudiobookPosition(300, 330, 1000), ['position' => 330, 'listened' => 30]);
check('audiobook: same position is not doubled', resolveAudiobookPosition(300, 300, 1000), ['position' => 300, 'listened' => 0]);
check('audiobook: moving back is a correction', resolveAudiobookPosition(300, 250, 1000), ['position' => 250, 'listened' => 0]);
check('audiobook: stops at the end', resolveAudiobookPosition(300, 1200, 1000), ['position' => 1000, 'listened' => 700]);
check('audiobook: unknown length', resolveAudiobookPosition(0, 45, null), ['position' => 45, 'listened' => 45]);

check('pages: counts differences, not page numbers', pagesReadByDate([
    session(1, '2026-12-01', 40),
    session(1, '2026-12-02', 65),
    session(1, '2026-12-02', 80),
]), ['2026-12-01' => 40, '2026-12-02' => 40]);
check('pages: books are counted separately', pagesReadByDate([
    session(1, '2026-12-01', 40),
    session(2, '2026-12-01', 10),
    session(1, '2026-12-02', 50),
]), ['2026-12-01' => 50, '2026-12-02' => 10]);
check('pages: going back counts as 0', pagesReadByDate([
    session(1, '2026-12-01', 100),
    session(1, '2026-12-02', 20),
    session(1, '2026-12-03', 35),
]), ['2026-12-01' => 100, '2026-12-02' => 0, '2026-12-03' => 15]);
check('pages: sessions without a page are skipped', pagesReadByDate([
    session(1, '2026-12-01', 40),
    session(1, '2026-12-02', null),
    session(1, '2026-12-03', 50),
]), ['2026-12-01' => 40, '2026-12-03' => 10]);

echo $failed ? "\n$failed failed\n" : "\nAll passed\n";
exit($failed ? 1 : 0);
