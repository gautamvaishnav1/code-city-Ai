import { Injectable } from "@nestjs/common";
import { CodeParser } from "./code.parser.interface.js";
import { FileGraph } from "./types.js";
import { readFileGraph } from "./babel.js";

@Injectable()

export class BabelAnalyzerService implements CodeParser{
    async parse(root: string, files: string[]): Promise<FileGraph[]> {
        const drafts :FileGraph[] = [];
        for(const file of files){
            drafts.push(await readFileGraph(root,file));
        }
        return drafts;
    }
}