/*
  Warnings:

  - Added the required column `shipment_date` to the `shipments` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "maps_url" TEXT;

-- AlterTable
ALTER TABLE "shipments" ADD COLUMN     "shipment_date" DATE NOT NULL;
