import { IsBoolean, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
export class AnalyzeUrlDto{
    @IsString()
    @Matches(/^https?:\/\/github\.com\/[^/]+\/[^/]+/, {
      message: 'repoUrl must be a GitHub repository URL',
    })
    repoUrl: string;


    @IsOptional()
    @IsString()
    @MaxLength(120)
    ref?: string;

    @IsOptional() @IsBoolean() force?: boolean;
}