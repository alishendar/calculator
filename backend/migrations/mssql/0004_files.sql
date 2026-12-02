/* =====================================================================================
   Calculator (Sottas) — migration 0004 : fichiers liés à un projet (photos de chantier)
   Les photos prises sur le chantier sont gardées ici, pas dans le navigateur du téléphone (place limitée).
   Accès : membres du projet seulement (contrôlé par l'API /api/files).
   ===================================================================================== */
CREATE TABLE dbo.T_ProjectFile (
    PK_ProjectFile   bigint IDENTITY(1,1) NOT NULL,
    FK_Project       int            NOT NULL,
    Name             nvarchar(260)  NOT NULL,
    ContentType      nvarchar(100)  NOT NULL,
    Size             int            NOT NULL,
    Data             varbinary(max) NOT NULL,
    FK_CreatedByUser int            NOT NULL,
    CreatedAt        datetime2(3)   NOT NULL CONSTRAINT DF_T_ProjectFile_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_T_ProjectFile PRIMARY KEY CLUSTERED (PK_ProjectFile),
    CONSTRAINT FK_T_ProjectFile_T_Project FOREIGN KEY (FK_Project) REFERENCES dbo.T_Project (PK_Project),
    CONSTRAINT FK_T_ProjectFile_T_User FOREIGN KEY (FK_CreatedByUser) REFERENCES dbo.T_User (PK_User)
);
CREATE INDEX IX_T_ProjectFile_FK_Project ON dbo.T_ProjectFile (FK_Project);
GO
