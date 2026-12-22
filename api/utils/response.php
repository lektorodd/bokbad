<?php
// JSON response helper functions
require_once __DIR__ . '/logger.php';

function sendResponse($success, $data = null, $httpCode = 200) {
    http_response_code($httpCode);
    $response = ['success' => $success];
    
    if ($data !== null) {
        $response = array_merge($response, $data);
    }
    
    // Auto-log server errors
    if ($httpCode >= 500) {
        Logger::error($data['error'] ?? 'Server error', [
            'httpCode' => $httpCode,
            'endpoint' => $_SERVER['REQUEST_URI'] ?? 'unknown',
            'method' => $_SERVER['REQUEST_METHOD'] ?? 'unknown',
            'ip' => $_SERVER['REMOTE_ADDR'] ?? 'unknown',
        ]);
    }
    
    echo json_encode($response);
    exit();
}

function sendError($message, $httpCode = 400) {
    sendResponse(false, ['error' => $message], $httpCode);
}

function sendSuccess($data = [], $httpCode = 200) {
    sendResponse(true, $data, $httpCode);
}

function getJsonInput() {
    $input = file_get_contents('php://input');
    $data = json_decode($input, true);
    
    if (json_last_error() !== JSON_ERROR_NONE) {
        sendError('Invalid JSON input', 400);
    }
    
    return $data ?? [];
}

function validateRequired($data, $fields) {
    $missing = [];
    
    foreach ($fields as $field) {
        if (!isset($data[$field]) || trim($data[$field]) === '') {
            $missing[] = $field;
        }
    }
    
    if (!empty($missing)) {
        sendError('Missing required fields: ' . implode(', ', $missing), 400);
    }
}

function sanitizeInput($str) {
    return htmlspecialchars(trim($str), ENT_QUOTES, 'UTF-8');
}

/**
 * New position in an audiobook after a session, plus the minutes listened.
 * $position is always absolute. A lower value is a correction, so it is stored
 * as is and counts as 0 minutes listened.
 */
function resolveAudiobookPosition($current, $position, $total = null) {
    $new = max(0, (int)$position);
    if ($total && $new > $total) {
        $new = (int)$total;
    }
    return ['position' => $new, 'listened' => max(0, $new - (int)$current)];
}

/**
 * Pages actually read per date.
 * For paper books `pages_read` holds the page the reader reached, not a count,
 * so each session counts the difference from the previous session of that book.
 * The first session of a book counts from page 0.
 *
 * $sessions: rows with book_id, session_date and pages_read, ordered by date and id.
 */
function pagesReadByDate($sessions) {
    $lastPage = [];
    $byDate = [];
    foreach ($sessions as $s) {
        $bookId = (int)$s['book_id'];
        $page = (int)$s['pages_read'];
        if ($page <= 0) {
            continue;
        }
        $pages = max(0, $page - ($lastPage[$bookId] ?? 0));
        $lastPage[$bookId] = $page;
        $byDate[$s['session_date']] = ($byDate[$s['session_date']] ?? 0) + $pages;
    }
    return $byDate;
}

/** Fetch a user's paper sessions and return pages read per date (all dates). */
function fetchPagesReadByDate($db, $userId) {
    $stmt = $db->prepare("
        SELECT rs.book_id, rs.session_date, rs.pages_read
        FROM bokbad_reading_sessions rs
        JOIN bokbad_books b ON rs.book_id = b.id
        WHERE rs.user_id = ? AND (b.format = 'paper' OR b.format IS NULL)
        ORDER BY rs.session_date, rs.id
    ");
    $stmt->execute([$userId]);
    return pagesReadByDate($stmt->fetchAll(PDO::FETCH_ASSOC));
}

/** @deprecated Use sanitizeInput() instead */
function sanitizeString($str) {
    return sanitizeInput($str);
}
