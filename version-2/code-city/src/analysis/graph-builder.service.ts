import { Injectable } from "@nestjs/common";
import { FileGraph, RepoGraph } from "./types.js";
import { buildRepoGraph } from "./graph.js";

 

 @Injectable()

 export class GraphBuilderService{
    build(files:FileGraph[]):RepoGraph{
        return buildRepoGraph(files)
    }
 }