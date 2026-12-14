{
  description = "omp-claude-compat dev shell: the formatter and runtimes the check chain shells out to";

  nixConfig = {
    extra-substituters = "https://nix.systemfsoftware.com";
    extra-trusted-public-keys = "nix-cache-1:wXA8I4DayNW9q6enUyQA/P/nT38pGSTLt374t3gsn7M=";
  };

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    comment-checker = {
      url = "github:systemfsoftware/comment-checker";
      inputs.nixpkgs.follows = "nixpkgs";
    };
    dprint.url = "github:systemfsoftware/dprint";
  };

  outputs = { self, nixpkgs, comment-checker, dprint }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      forEachSystem = fn: nixpkgs.lib.genAttrs systems (system: fn nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forEachSystem (pkgs: {
        default = pkgs.mkShell {
          packages = [
            dprint.packages.${pkgs.stdenv.hostPlatform.system}.default
            comment-checker.packages.${pkgs.stdenv.hostPlatform.system}.comment-checker
            pkgs.nodejs_24
            pkgs.deno
          ];
          shellHook = ''
            mkdir -p "$HOME/.cache/corepack-shims"
            corepack enable pnpm --install-directory "$HOME/.cache/corepack-shims"
            export PATH="$HOME/.cache/corepack-shims:$PATH"
          '';
        };
      });
    };
}
