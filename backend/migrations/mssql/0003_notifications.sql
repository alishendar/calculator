/* =====================================================================================
   Calculator (Sottas) — migration 0003 : notifications du site
   Une ligne par personne et par événement (tâche attribuée, PV, double contrôle, rappel d'échéance).
   DedupeKey évite d'envoyer deux fois la même notification (ex. rappel d'une tâche pour une échéance).
   ===================================================================================== */
CREATE TABLE dbo.T_Notification (
    PK_Notification bigint IDENTITY(1,1) NOT NULL,
    FK_User         int            NOT NULL,
    Kind            nvarchar(40)   NOT NULL,
    Title           nvarchar(400)  NOT NULL,
    Body            nvarchar(2000) NOT NULL CONSTRAINT DF_T_Notification_Body DEFAULT (N''),
    Link            nvarchar(600)  NOT NULL CONSTRAINT DF_T_Notification_Link DEFAULT (N''),
    ProjectHubId    nvarchar(200)  COLLATE Latin1_General_100_BIN2 NULL,
    FK_ActorUser    int            NULL,
    DedupeKey       nvarchar(400)  COLLATE Latin1_General_100_BIN2 NOT NULL,
    CreatedAt       datetime2(3)   NOT NULL CONSTRAINT DF_T_Notification_CreatedAt DEFAULT (SYSUTCDATETIME()),
    ReadAt          datetime2(3)   NULL,
    MailedAt        datetime2(3)   NULL,
    CONSTRAINT PK_T_Notification PRIMARY KEY CLUSTERED (PK_Notification),
    CONSTRAINT UQ_T_Notification_User_Dedupe UNIQUE (FK_User, DedupeKey),
    CONSTRAINT FK_T_Notification_T_User FOREIGN KEY (FK_User) REFERENCES dbo.T_User (PK_User),
    CONSTRAINT FK_T_Notification_T_User_Actor FOREIGN KEY (FK_ActorUser) REFERENCES dbo.T_User (PK_User)
);
CREATE INDEX IX_T_Notification_User ON dbo.T_Notification (FK_User, CreatedAt DESC);
GO
