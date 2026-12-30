-- CreateTable
CREATE TABLE "FacePhoto" (
    "childId" UUID NOT NULL,
    "parentId" UUID NOT NULL,
    "fileKey" VARCHAR(120) NOT NULL,
    "mimeType" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "FacePhoto_pkey" PRIMARY KEY ("childId")
);

-- CreateTable
CREATE TABLE "ColoringBook" (
    "id" UUID NOT NULL,
    "childId" UUID NOT NULL,
    "parentId" UUID NOT NULL,
    "title" VARCHAR(60) NOT NULL,
    "idea" VARCHAR(400) NOT NULL,
    "style" VARCHAR(20) NOT NULL,
    "useFace" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ColoringBook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ColoringBookPage" (
    "id" UUID NOT NULL,
    "bookId" UUID NOT NULL,
    "n" SMALLINT NOT NULL,
    "prompt" VARCHAR(300) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'PENDING',
    "imageKey" VARCHAR(120),
    "coloredKey" VARCHAR(120),
    "version" INTEGER NOT NULL DEFAULT 0,
    "error" VARCHAR(200),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ColoringBookPage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FacePhoto_parentId_idx" ON "FacePhoto"("parentId");

-- CreateIndex
CREATE INDEX "ColoringBook_childId_createdAt_idx" ON "ColoringBook"("childId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ColoringBookPage_status_idx" ON "ColoringBookPage"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ColoringBookPage_bookId_n_key" ON "ColoringBookPage"("bookId", "n");

-- AddForeignKey
ALTER TABLE "ColoringBookPage" ADD CONSTRAINT "ColoringBookPage_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "ColoringBook"("id") ON DELETE CASCADE ON UPDATE CASCADE;
