import type { Express } from 'express';
import assert from 'node:assert/strict';
import request from 'supertest';

export async function login(
    app: Express,
    email = 'customer@example.com',
): Promise<string> {
    const response = await request(app)
        .post('/login')
        .send({
            email,
            password: 'TestPassword123!',
        });

    assert.equal(response.status, 200);
    assert.equal(typeof response.body.token, 'string');

    return response.body.token;
}
