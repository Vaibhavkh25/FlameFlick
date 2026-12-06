-- Vendors who sign up themselves start as PENDING until an admin approves them.
ALTER TYPE "VendorStatus" ADD VALUE 'PENDING' BEFORE 'ACTIVE';
