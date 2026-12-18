/**
 * Tests for /api/academics/workflow route
 */

import { describe, it, expect, beforeEach } from '@jest/globals';
import { POST } from '@/app/api/academics/workflow/route';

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
    add: jest.fn(),
  })),
}));

// Mock API auth
jest.mock('@/lib/api-auth', () => ({
  getRequestPrincipal: jest.fn(),
}));

describe('Academics Workflow API', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockGetRequestPrincipal = require('@/lib/api-auth').getRequestPrincipal;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockGetAdminDb = require('@/lib/firebase-admin').getAdminDb;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/academics/workflow', () => {
    it('should return 401 when not authenticated', async () => {
      mockGetRequestPrincipal.mockResolvedValue(null);

      const request = new Request('http://localhost/api/academics/workflow', {
        method: 'POST',
        body: JSON.stringify({ action: 'create_submission', payload: {} }),
      });

      const response = await POST(request);
      expect(response.status).toBe(401);
    });

    it('should handle assignment creation action', async () => {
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
          add: jest.fn(),
        })),
      } as any);

      const request = new Request('http://localhost/api/academics/workflow', {
        method: 'POST',
        body: JSON.stringify({
          action: 'create_assignment',
          payload: {
            classId: 'class-1',
            title: 'Assignment 1',
            description: 'Test assignment',
            dueDate: '2026-12-31T23:59:59Z',
            workType: 'homework',
          },
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.assignment).toBeDefined();
    });

    it('should handle review action for submission', async () => {
      mockGetRequestPrincipal.mockResolvedValue({
        uid: 'test-user',
        isSuperAdmin: false,
        isStaff: true,
        branchId: 'test-branch',
        isManagement: false,
        isSelfService: false,
        authEmail: 'teacher@test.com',
        isTeacher: true,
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
          add: jest.fn(),
        })),
      } as any);

      const request = new Request('http://localhost/api/academics/workflow', {
        method: 'POST',
        body: JSON.stringify({
          action: 'review_submission',
          payload: {
            submissionId: 'sub-1',
            teacherId: 'teacher-1',
            feedback: 'Good work!',
            grade: 85,
            status: 'reviewed',
          },
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.feedback).toBe('Good work!');
    });

    it('should handle reminder sending action', async () => {
      mockGetRequestPrincipal.mockResolvedValue({
        uid: 'test-user',
        isSuperAdmin: false,
        isStaff: true,
        branchId: 'test-branch',
        isManagement: false,
        isSelfService: false,
        authEmail: 'teacher@test.com',
        isTeacher: true,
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
          add: jest.fn(),
        })),
      } as any);

      const request = new Request('http://localhost/api/academics/workflow', {
        method: 'POST',
        body: JSON.stringify({
          action: 'send_reminders',
          payload: {
            assignmentId: 'assign-1',
            reminderType: 'due_soon',
            branchId: 'test-branch',
            classId: 'class-1',
          },
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.processed).toBeGreaterThan(0);
    });

    it('should return 400 for invalid action', async () => {
      mockGetRequestPrincipal.mockResolvedValue({
        uid: 'test-user',
        isSuperAdmin: true,
        isStaff: false,
        branchId: 'test-branch',
        isManagement: false,
        isSelfService: false,
        authEmail: 'admin@test.com',
      } as any);

      const request = new Request('http://localhost/api/academics/workflow', {
        method: 'POST',
        body: JSON.stringify({
          action: 'invalid_action',
          payload: {},
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(400);
      const data = await response.json();
      expect(data.error).toContain('Invalid action');
    });
  });
});

