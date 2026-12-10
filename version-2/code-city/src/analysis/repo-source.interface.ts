export interface FetchedRepo{
    folder:string;
    commit:string;
    cleanup:()=>Promise<void>
};

export interface RepoSource{
    fetch(owner:string, repo:string,ref?:string):Promise<FetchedRepo>
};

export const REPO_SOURCE = Symbol('REPO_SOURCE')