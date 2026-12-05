import { Module } from "@nestjs/common";
import { UitvoeringController } from "./uitvoering.controller.js";

@Module({ controllers: [UitvoeringController] })
export class UitvoeringModule {}
