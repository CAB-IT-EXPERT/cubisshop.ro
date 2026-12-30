<?php
declare(strict_types=1);

// External credentials are deliberately separate from CRM sessions and website endpoints.
define('CUBIS_AUTOMATION_REQUEST', true);
require_once __DIR__ . '/automation-gateway.php';
require __DIR__ . '/api.php';
