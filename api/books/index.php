<?php
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/auth_middleware.php';
require_once __DIR__ . '/../utils/response.php';

requireAuth();
requireCsrf();

$db = Database::getInstance()->getConnection();
$userId = getCurrentUserId();

// Handle different HTTP methods
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        handleGetBooks($db, $userId);
        break;
    case 'POST':
        handleCreateBook($db, $userId);
        break;
    case 'PUT':
        handleUpdateBook($db, $userId);
        break;
    case 'DELETE':
        handleDeleteBook($db, $userId);
        break;
    default:
        sendError('Method not allowed', 405);
}

// Normalize book row from DB to typed JSON response
function serializeBook($book) {
    $book['authors'] = json_decode($book['authors'] ?? '[]');
    $book['genres'] = json_decode($book['genres'] ?? '[]');
    $book['topics'] = json_decode($book['topics'] ?? '[]');
    $book['id'] = (int)$book['id'];
    $book['user_id'] = (int)$book['user_id'];
    $book['is_audiobook'] = (bool)$book['is_audiobook'];
    $book['format'] = $book['format'] ?? 'paper';
    $book['total_pages'] = $book['total_pages'] ? (int)$book['total_pages'] : null;
    $book['current_page'] = (int)($book['current_page'] ?? 0);
    $book['total_duration_min'] = $book['total_duration_min'] ? (int)$book['total_duration_min'] : null;
    $book['current_duration_min'] = (int)($book['current_duration_min'] ?? 0);
    $book['current_percentage'] = (float)($book['current_percentage'] ?? 0);
    $book['series_id'] = $book['series_id'] ? (int)$book['series_id'] : null;
    $book['series_name'] = $book['series_name'] ?? null;
    $book['series_order'] = $book['series_order'] ? (int)$book['series_order'] : null;
    return $book;
}

// GET all bokbad_books with optional filters and pagination
function handleGetBooks($db, $userId) {
    $status = $_GET['status'] ?? null;
    $genre = $_GET['genre'] ?? null;
    $topic = $_GET['topic'] ?? null;
    $search = $_GET['search'] ?? null;
    $isAudiobook = $_GET['isAudiobook'] ?? null;
    $page = isset($_GET['page']) ? max(1, (int)$_GET['page']) : null;
    $limit = isset($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 50;
    
    $baseQuery = "FROM bokbad_books b LEFT JOIN bokbad_series s ON b.series_id = s.id WHERE b.user_id = ?";
    $params = [$userId];
    
    // Add status filter
    if ($status && in_array($status, ['want-to-read', 'reading', 'read', 'up-next'])) {
        $baseQuery .= " AND b.status = ?";
        $params[] = $status;
    }
    
    // Add search filter
    if ($search) {
        $baseQuery .= " AND (b.name LIKE ? OR JSON_SEARCH(b.authors, 'one', ?) IS NOT NULL)";
        $searchTerm = "%{$search}%";
        $params[] = $searchTerm;
        $params[] = $searchTerm;
    }
    
    // Add genre filter
    if ($genre) {
        $baseQuery .= " AND JSON_SEARCH(b.genres, 'one', ?) IS NOT NULL";
        $params[] = $genre;
    }
    
    // Add topic filter
    if ($topic) {
        $baseQuery .= " AND JSON_SEARCH(b.topics, 'one', ?) IS NOT NULL";
        $params[] = $topic;
    }
    
    // Add audiobook filter
    if ($isAudiobook !== null) {
        $baseQuery .= " AND b.is_audiobook = ?";
        $params[] = (int)$isAudiobook;
    }
    
    // When page param is provided, return paginated response
    if ($page !== null) {
        // Count total matching rows
        $countStmt = $db->prepare("SELECT COUNT(*) as total " . $baseQuery);
        $countStmt->execute($params);
        $total = (int)$countStmt->fetch()['total'];
        $totalPages = max(1, (int)ceil($total / $limit));
        
        // Fetch page
        $offset = ($page - 1) * $limit;
        $query = "SELECT b.*, s.name as series_name " . $baseQuery . " ORDER BY b.created_at DESC LIMIT ? OFFSET ?";
        $pageParams = array_merge($params, [$limit, $offset]);
        $stmt = $db->prepare($query);
        $stmt->execute($pageParams);
        $bokbad_books = $stmt->fetchAll();
        $bokbad_books = array_map('serializeBook', $bokbad_books);
        
        sendSuccess([
            'books' => $bokbad_books,
            'page' => $page,
            'limit' => $limit,
            'total' => $total,
            'totalPages' => $totalPages
        ]);
    }
    
    // No page param: return all books (backward compatible)
    $query = "SELECT b.*, s.name as series_name " . $baseQuery . " ORDER BY b.created_at DESC";
    $stmt = $db->prepare($query);
    $stmt->execute($params);
    $bokbad_books = $stmt->fetchAll();
    $bokbad_books = array_map('serializeBook', $bokbad_books);
    
    sendSuccess(['books' => $bokbad_books]);
}

// POST create new book
function handleCreateBook($db, $userId) {
    $data = getJsonInput();
    validateRequired($data, ['name', 'status']);
    
    $name = sanitizeString($data['name']);
    $authors = $data['authors'] ?? [];
    $coverImage = $data['coverImage'] ?? null;
    $genres = $data['genres'] ?? [];
    $topics = $data['topics'] ?? [];
    $status = $data['status'];
    $thoughts = $data['thoughts'] ?? null;
    $startDate = $data['startDate'] ?? null;
    $finishDate = $data['finishDate'] ?? null;
    $finishDatePrecision = $data['finishDatePrecision'] ?? 'day';
    if (!in_array($finishDatePrecision, ['day', 'month', 'year'])) {
        $finishDatePrecision = 'day';
    }
    $isbn = $data['isbn'] ?? null;
    $isAudiobook = !empty($data['isAudiobook']) ? 1 : 0;
    $format = $data['format'] ?? ($isAudiobook ? 'audiobook' : 'paper');
    $totalPages = isset($data['totalPages']) ? (int)$data['totalPages'] : null;
    $currentPage = isset($data['currentPage']) ? (int)$data['currentPage'] : 0;
    $totalDurationMin = isset($data['totalDurationMin']) ? (int)$data['totalDurationMin'] : null;
    $currentDurationMin = isset($data['currentDurationMin']) ? (int)$data['currentDurationMin'] : 0;
    $currentPercentage = isset($data['currentPercentage']) ? (float)$data['currentPercentage'] : 0;
    
    // Derive is_audiobook from format
    $isAudiobook = $format === 'audiobook' ? 1 : 0;
    
    // Validate status
    if (!in_array($status, ['want-to-read', 'reading', 'read', 'up-next'])) {
        sendError('Invalid status. Must be: want-to-read, reading, read, or up-next');
    }
    
    // When marking as read, set progress to 100%
    if ($status === 'read') {
        if ($format === 'paper' && $totalPages) {
            $currentPage = $totalPages;
        } elseif ($format === 'ebook') {
            $currentPercentage = 100.0;
        } elseif ($format === 'audiobook' && $totalDurationMin) {
            $currentDurationMin = $totalDurationMin;
        }
    }
    
    // Check if progress is at 100% and auto-mark as read
    $progressAt100 = false;
    if ($format === 'paper' && $totalPages && $currentPage >= $totalPages) {
        $progressAt100 = true;
    } elseif ($format === 'ebook' && $currentPercentage >= 100) {
        $progressAt100 = true;
    } elseif ($format === 'audiobook' && $totalDurationMin && $currentDurationMin >= $totalDurationMin) {
        $progressAt100 = true;
    }
    
    if ($progressAt100 && $status !== 'read') {
        $status = 'read';
    }
    
    // Auto-set finish date if status is 'read' and no date provided
    if ($status === 'read' && !$finishDate) {
        $finishDate = date('Y-m-d');
        $finishDatePrecision = 'day';
    }
    
    // Normalize finish_date based on precision
    if ($finishDate && $finishDatePrecision === 'year') {
        $finishDate = $finishDate . '-07-01';
    } elseif ($finishDate && $finishDatePrecision === 'month') {
        $finishDate = $finishDate . '-15';
    }
    
    $seriesId = isset($data['seriesId']) ? (int)$data['seriesId'] : null;
    $seriesOrder = isset($data['seriesOrder']) ? (int)$data['seriesOrder'] : null;
    
    $stmt = $db->prepare("
        INSERT INTO bokbad_books (user_id, name, authors, cover_image, genres, topics, status, thoughts, start_date, finish_date, finish_date_precision, isbn, is_audiobook, format, total_pages, current_page, total_duration_min, current_duration_min, current_percentage, series_id, series_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    
    $stmt->execute([
        $userId,
        $name,
        json_encode($authors),
        $coverImage,
        json_encode($genres),
        json_encode($topics),
        $status,
        $thoughts,
        $startDate,
        $finishDate,
        $finishDatePrecision,
        $isbn,
        $isAudiobook,
        $format,
        $totalPages,
        $currentPage,
        $totalDurationMin,
        $currentDurationMin,
        $currentPercentage,
        $seriesId ?: null,
        $seriesOrder ?: null
    ]);
    
    $bookId = $db->lastInsertId();
    
    // Fetch and return created book (with series name)
    $stmt = $db->prepare("SELECT b.*, s.name as series_name FROM bokbad_books b LEFT JOIN bokbad_series s ON b.series_id = s.id WHERE b.id = ?");
    $stmt->execute([$bookId]);
    $book = $stmt->fetch();
    
    $book = serializeBook($book);
    
    sendSuccess(['book' => $book], 201);
}

// PUT update book
function handleUpdateBook($db, $userId) {
    $data = getJsonInput();
    validateRequired($data, ['id']);
    
    $bookId = (int)$data['id'];
    
    // Fetch current book data to check format and totals for progress sync
    $stmt = $db->prepare("SELECT * FROM bokbad_books WHERE id = ? AND user_id = ?");
    $stmt->execute([$bookId, $userId]);
    $currentBook = $stmt->fetch();
    if (!$currentBook) {
        sendError('Book not found', 404);
    }
    
    // Build update query dynamically
    $updates = [];
    $params = [];
    
    if (isset($data['name'])) {
        $updates[] = "name = ?";
        $params[] = sanitizeString($data['name']);
    }
    if (isset($data['authors'])) {
        $updates[] = "authors = ?";
        $params[] = json_encode($data['authors']);
    }
    if (isset($data['coverImage'])) {
        $updates[] = "cover_image = ?";
        $params[] = $data['coverImage'];
    }
    if (isset($data['genres'])) {
        $updates[] = "genres = ?";
        $params[] = json_encode($data['genres']);
    }
    if (isset($data['topics'])) {
        $updates[] = "topics = ?";
        $params[] = json_encode($data['topics']);
    }
    if (isset($data['status'])) {
        if (!in_array($data['status'], ['want-to-read', 'reading', 'read', 'up-next'])) {
            sendError('Invalid status');
        }
        $updates[] = "status = ?";
        $params[] = $data['status'];
        
        // Auto-set finish date when marking as read, but never replace one that exists
        if ($data['status'] === 'read' && !isset($data['finishDate']) && !$currentBook['finish_date']) {
            $updates[] = "finish_date = ?";
            $params[] = date('Y-m-d');
            $updates[] = "finish_date_precision = ?";
            $params[] = 'day';
        }
        
        // NOTE: We intentionally do NOT auto-clear finish_date when moving away from 'read'.
        // Auto-clearing risks destroying historical data (e.g. a book finished in 2022).
        // Users can manually clear the finish date in the edit form if needed.
        
        // When marking as read, set progress to 100%
        if ($data['status'] === 'read') {
            $format = $data['format'] ?? $currentBook['format'] ?? 'paper';
            
            if ($format === 'paper') {
                $totalPages = $data['totalPages'] ?? $currentBook['total_pages'];
                if ($totalPages) {
                    $updates[] = "current_page = ?";
                    $params[] = (int)$totalPages;
                }
            } elseif ($format === 'ebook') {
                $updates[] = "current_percentage = ?";
                $params[] = 100.0;
            } elseif ($format === 'audiobook') {
                $totalDuration = $data['totalDurationMin'] ?? $currentBook['total_duration_min'];
                if ($totalDuration) {
                    $updates[] = "current_duration_min = ?";
                    $params[] = (int)$totalDuration;
                }
            }
        }
    }
    if (array_key_exists('thoughts', $data)) {
        $updates[] = "thoughts = ?";
        $params[] = $data['thoughts'];
    }
    if (array_key_exists('startDate', $data)) {
        $updates[] = "start_date = ?";
        $params[] = $data['startDate'] ?: null;
    }
    if (array_key_exists('finishDate', $data)) {
        $finishDateVal = $data['finishDate'] ?: null;
        $fdp = $data['finishDatePrecision'] ?? 'day';
        if (!in_array($fdp, ['day', 'month', 'year'])) $fdp = 'day';
        // Normalize date based on precision
        if ($finishDateVal && $fdp === 'year') {
            $finishDateVal = $finishDateVal . '-07-01';
        } elseif ($finishDateVal && $fdp === 'month') {
            $finishDateVal = $finishDateVal . '-15';
        }
        $updates[] = "finish_date = ?";
        $params[] = $finishDateVal;
        $updates[] = "finish_date_precision = ?";
        $params[] = $fdp;
    } elseif (isset($data['finishDatePrecision'])) {
        $fdp = $data['finishDatePrecision'];
        if (in_array($fdp, ['day', 'month', 'year'])) {
            $updates[] = "finish_date_precision = ?";
            $params[] = $fdp;
        }
    }
    if (array_key_exists('isbn', $data)) {
        $updates[] = "isbn = ?";
        $params[] = $data['isbn'];
    }
    if (isset($data['isAudiobook'])) {
        $updates[] = "is_audiobook = ?";
        $params[] = !empty($data['isAudiobook']) ? 1 : 0;
    }
    if (isset($data['format'])) {
        $updates[] = "format = ?";
        $params[] = $data['format'];
        // Sync is_audiobook
        $updates[] = "is_audiobook = ?";
        $params[] = $data['format'] === 'audiobook' ? 1 : 0;
    }
    if (array_key_exists('totalPages', $data)) {
        $updates[] = "total_pages = ?";
        $params[] = $data['totalPages'] ? (int)$data['totalPages'] : null;
    }
    if (isset($data['currentPage'])) {
        $updates[] = "current_page = ?";
        $params[] = (int)$data['currentPage'];
    }
    if (array_key_exists('totalDurationMin', $data)) {
        $updates[] = "total_duration_min = ?";
        $params[] = $data['totalDurationMin'] ? (int)$data['totalDurationMin'] : null;
    }
    if (isset($data['currentDurationMin'])) {
        $updates[] = "current_duration_min = ?";
        $params[] = (int)$data['currentDurationMin'];
    }
    if (isset($data['currentPercentage'])) {
        $updates[] = "current_percentage = ?";
        $params[] = (float)$data['currentPercentage'];
    }
    if (array_key_exists('seriesId', $data)) {
        $updates[] = "series_id = ?";
        $params[] = $data['seriesId'] ? (int)$data['seriesId'] : null;
    }
    if (array_key_exists('seriesOrder', $data)) {
        $updates[] = "series_order = ?";
        $params[] = $data['seriesOrder'] !== null ? (int)$data['seriesOrder'] : null;
    }
    
    // Check if progress has reached 100% and auto-mark as read
    // Only do this if the user didn't explicitly set a status
    if (!isset($data['status'])) {
        $format = $data['format'] ?? $currentBook['format'] ?? 'paper';
        $currentStatus = $currentBook['status'];
    
        if ($currentStatus !== 'read') {
            $progressAt100 = false;
            
            if ($format === 'paper') {
                $currentPage = $data['currentPage'] ?? $currentBook['current_page'];
                $totalPages = $data['totalPages'] ?? $currentBook['total_pages'];
                if ($totalPages && $currentPage >= $totalPages) {
                    $progressAt100 = true;
                }
            } elseif ($format === 'ebook') {
                $currentPercentage = $data['currentPercentage'] ?? $currentBook['current_percentage'];
                if ($currentPercentage >= 100) {
                    $progressAt100 = true;
                }
            } elseif ($format === 'audiobook') {
                $currentDuration = $data['currentDurationMin'] ?? $currentBook['current_duration_min'];
                $totalDuration = $data['totalDurationMin'] ?? $currentBook['total_duration_min'];
                if ($totalDuration && $currentDuration >= $totalDuration) {
                    $progressAt100 = true;
                }
            }
            
            if ($progressAt100) {
                $updates[] = "status = ?";
                $params[] = 'read';
                
                // Auto-set finish date if not already set
                if (!isset($data['finishDate']) && !$currentBook['finish_date']) {
                    $updates[] = "finish_date = ?";
                    $params[] = date('Y-m-d');
                    $updates[] = "finish_date_precision = ?";
                    $params[] = 'day';
                }
            }
        }
    }
    
    if (empty($updates)) {
        sendError('No fields to update');
    }
    
    $params[] = $bookId;
    $params[] = $userId;
    
    $query = "UPDATE bokbad_books SET " . implode(', ', $updates) . " WHERE id = ? AND user_id = ?";
    $stmt = $db->prepare($query);
    $stmt->execute($params);
    
    // Fetch and return updated book (with series name)
    $stmt = $db->prepare("SELECT b.*, s.name as series_name FROM bokbad_books b LEFT JOIN bokbad_series s ON b.series_id = s.id WHERE b.id = ?");
    $stmt->execute([$bookId]);
    $book = $stmt->fetch();
    
    $book = serializeBook($book);
    
    sendSuccess(['book' => $book]);
}

// DELETE book
function handleDeleteBook($db, $userId) {
    $bookId = $_GET['id'] ?? null;
    
    if (!$bookId) {
        sendError('Book ID required');
    }
    
    // Get book to delete cover image
    $stmt = $db->prepare("SELECT cover_image FROM bokbad_books WHERE id = ? AND user_id = ?");
    $stmt->execute([$bookId, $userId]);
    $book = $stmt->fetch();
    
    if (!$book) {
        sendError('Book not found', 404);
    }
    
    // Delete cover image if exists
    if ($book['cover_image']) {
        require_once __DIR__ . '/../utils/image_processor.php';
        ImageProcessor::deleteImage($book['cover_image']);
    }
    
    // Delete book
    $stmt = $db->prepare("DELETE FROM bokbad_books WHERE id = ? AND user_id = ?");
    $stmt->execute([$bookId, $userId]);
    
    sendSuccess(['message' => 'Book deleted successfully']);
}
