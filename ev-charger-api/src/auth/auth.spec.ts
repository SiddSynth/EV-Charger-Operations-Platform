import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { AuthGuard, RolesGuard } from './auth.guard';
import { hashPassword, verifyPassword } from './password.util';
import { signAuthToken, verifyAuthToken } from './token.util';

describe('Auth utilities and guards', () => {
  it('hashes passwords with scrypt and verifies them securely', () => {
    const hashed = hashPassword('strong-secret-123');
    expect(hashed.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('strong-secret-123', hashed)).toEqual({
      valid: true,
      needsRehash: false,
    });
    expect(verifyPassword('wrong-password', hashed)).toEqual({
      valid: false,
      needsRehash: false,
    });
  });

  it('flags legacy unhashed passwords for transparent migration', () => {
    expect(verifyPassword('legacy123', 'legacy123')).toEqual({
      valid: true,
      needsRehash: true,
    });
  });

  it('signs and verifies HMAC-SHA256 tokens and rejects tampered tokens', () => {
    process.env.AUTH_SECRET = 'test-auth-secret-for-unit-tests';
    const token = signAuthToken({
      id: 1,
      email: 'vishal@evcompany.com',
      name: 'Vishal',
      role: 'Admin',
    });

    const payload = verifyAuthToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe(1);
    expect(payload?.role).toBe('Admin');

    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(verifyAuthToken(tampered)).toBeNull();
  });

  it('rejects missing bearer tokens in AuthGuard', async () => {
    const userRepo = { findOne: jest.fn() };
    const guard = new AuthGuard(userRepo as any);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: {} }),
      }),
    } as any;

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects inactive users even with a valid token', async () => {
    process.env.AUTH_SECRET = 'test-auth-secret-for-unit-tests';
    const token = signAuthToken({
      id: 3,
      email: 'rahul@evcompany.com',
      name: 'Rahul',
      role: 'Employee',
    });

    const userRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 3,
        email: 'rahul@evcompany.com',
        name: 'Rahul',
        role: 'Employee',
        status: 'Inactive',
      }),
    };

    const guard = new AuthGuard(userRepo as any);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: { authorization: `Bearer ${token}` },
        }),
      }),
    } as any;

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('enforces Admin role in RolesGuard', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['Admin']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    const employeeContext = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 2, role: 'Employee' },
        }),
      }),
    } as any;

    expect(() => guard.canActivate(employeeContext)).toThrow(
      ForbiddenException,
    );

    const adminContext = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 1, role: 'Admin' },
        }),
      }),
    } as any;

    expect(guard.canActivate(adminContext)).toBe(true);
  });
});
