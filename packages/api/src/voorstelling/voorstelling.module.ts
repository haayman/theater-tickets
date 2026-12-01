import { Module } from "@nestjs/common";
import { VoorstellingController } from "./voorstelling.controller.js";

@Module({ controllers: [VoorstellingController] })
export class VoorstellingModule {}
