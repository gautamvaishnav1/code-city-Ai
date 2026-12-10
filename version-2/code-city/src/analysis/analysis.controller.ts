import { Body, Controller, Post } from '@nestjs/common';
import { AnalysisService } from './analysis.service.js';
import { AnalyzeUrlDto } from './analysis-url.dto.js';

@Controller('analysis')
export class AnalysisController {
    constructor(private readonly analysisService:AnalysisService){}

    @Post('url')
    async analyzeUrl(@Body() dto :AnalyzeUrlDto){
      const res= await this.analysisService.analyze(dto)
      const {graph,...rest} = res;
      return rest
    }

}
