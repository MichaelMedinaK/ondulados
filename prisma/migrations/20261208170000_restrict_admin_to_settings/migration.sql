UPDATE "Role"
SET "permissions" = ARRAY[]::"Permission"[],
    "description" = 'Gestiona usuarios y parámetros de precio',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "name" = 'ADMIN';
