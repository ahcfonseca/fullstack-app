import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeTraceAttributes } from './trace-attributes.js';

test('exports only approved technical trace attributes', () => {
    const attributes = {
        'http.request.method': 'GET',
        'http.route': '/products',
        'http.response.status_code': 200,
        'db.system.name': 'postgresql',
        'db.operation.name': 'SELECT',
        'url.full': 'https://example.com/products?token=private-token',
        'url.query': 'token=private-token',
        'http.url': 'https://example.com/products?token=private-token',
        'http.target': '/products?token=private-token',
        'http.request.header.authorization': 'Bearer private-token',
        'http.request.header.cookie': 'session=private-session',
        'db.statement': "SELECT * FROM users WHERE email = 'private@example.com'",
        'db.query.text': "SELECT * FROM users WHERE email = 'private@example.com'",
        'db.query.parameters': ['private-password'],
        'exception.message': 'private database error',
        'exception.stacktrace': 'private stack trace',
        'user.email': 'private@example.com',
    };

    assert.deepEqual(sanitizeTraceAttributes(attributes), {
        'http.request.method': 'GET',
        'http.route': '/products',
        'http.response.status_code': 200,
        'db.system.name': 'postgresql',
        'db.operation.name': 'SELECT',
    });
    assert.equal(attributes['url.query'], 'token=private-token');
});

test('rejects sensitive values hidden under approved attribute names', () => {
    assert.deepEqual(sanitizeTraceAttributes({
        'http.method': 'private-password',
        'http.route': '/products?token=private-token',
        'http.status_code': 'private-status',
        'db.system': 'private-user@example.com',
        'db.operation': "SELECT * FROM users WHERE password = 'private-password'",
    }), {});
});
