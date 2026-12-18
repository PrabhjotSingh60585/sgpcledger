/**
 * Tests for /api/academics/files route
 * Note: These tests use jest-style mocking. In a real test setup, you would
 * need to mock Firebase Firestore and the authentication middleware.
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { POST } from '@/app/api/academics/files/route';

// Mock Firebase Firestore
jest.mock('@/lib/firebase-admin', () => ({
  getAdminDb: jest.fn(() => ({
    collection: jest.fn(() => ({
      doc: jest.fn(() => ({
        get: jest.fn(),
        set: jest.fn(),
        delete: jest.fn(),
        collection: jest.fn(() => ({
          get: jest.fn(),
          add: jest.fn(),
        })),
      })),
    })),
    batch: jest.fn(() => ({
      set: jest.fn(),
      delete: jest.fn(),
      commit: jest.fn(),
    })),
  })),
}));

// Mock API auth
jest.mock('@/lib/api-auth', () => ({
  getRequestPrincipal: jest.fn(),
}));

describe('Academics Files API', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockGetRequestPrincipal = require('@/lib/api-auth').getRequestPrincipal;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockGetAdminDb = require('@/lib/firebase-admin').getAdminDb;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/academics/files', () => {
    it('should return 401 when not authenticated', async () => {
      mockGetRequestPrincipal.mockResolvedValue(null);

      const request = new Request('http://localhost/api/academics/files', {
        method: 'POST',
        body: JSON.stringify({ action: 'upload', files: [] }),
      });

      const response = await POST(request);
      expect(response.status).toBe(401);
    });

    it('should handle upload action', async () => {
      mockGetRequestPrincipal.mockResolvedValue({
        uid: 'test-user',
        isSuperAdmin: false,
        isStaff: false,
        branchId: 'test-branch',
        isManagement: false,
        isSelfService: false,
        authEmail: 'teacher@test.com',
      } as any);
      mockGetAdminDb.mockReturnValue({
        collection: jest.fn(() => ({
          doc: jest.fn(() => ({
            get: jest.fn(),
            set: jest.fn(),
            delete: jest.fn(),
            collection: jest.fn(() => ({
              get: jest.fn(),
              add: jest.fn(),
            })),
          })),
          batch: jest.fn(() => ({
            set: jest.fn(),
            delete: jest.fn(),
            commit: jest.fn(),
          })),
        })),
      } as any);

      const request = new Request('http://localhost/api/academics/files', {
        method: 'POST',
        body: JSON.stringify({
          action: 'upload',
          files: [
            {
              fileName: 'test.pdf',
              mimeType: 'application/pdf',
              sizeBytes: 1024,
              chunkCount: 1,
              previewable: true,
              audience: 'teacher',
              classId: 'class-1',
              section: 'A',
            },
          ],
          scope: {
            branchId: 'test-branch',
            classId: 'class-1',
            materialId: 'material-1',
          },
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.files).toBeDefined();
    });

    it('should handle delete action', async () => {
      mockGetRequestPrincipal.mockResolvedValue({
        uid: 'test-user',
        isSuperAdmin: true,
        isStaff: false,
        branchId: 'test-branch',
        isManagement: false,
        isSelfService: false,
        authEmail: 'admin@test.com',
      } as any);
      mockGetAdminDb.mockReturnValue({
        collection: jest.fn(() => ({
          doc: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({
              exists: true,
              data: () => ({ id: 'test-id', fileName: 'test.pdf' }),
            }),
            set: jest.fn(),
            delete: jest.fn(),
            collection: jest.fn(() => ({
              get: jest.fn(),
              add: jest.fn(),
            })),
          })),
          batch: jest.fn(() => ({
            set: jest.fn(),
            delete: jest.fn(),
            commit: jest.fn(),
          })),
        })),
      } as any);

      const request = new Request('http://localhost/api/academics/files', {
        method: 'POST',
        body: JSON.stringify({
          action: 'delete',
          fileId: 'test-id',
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.deleted).toBe('test-id');
    });
  });
});

