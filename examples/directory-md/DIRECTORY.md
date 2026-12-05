# Directory Markdown example

## Overview

### Purpose

Teach agents how to find the directory context they need.

### Rationale

A shared inventory avoids repeating descriptions under directories that follow the same layout.

### Responsibilities

Demonstrate the document format, the inventory check, and the read-only navigation command.

### Integration Review

Compare the rule configuration with the sample inventory before checking individual files.

### Implementation

Build the workspace and run the navigation command against this directory first.

## Files

- `qg.config.yaml`: Enables the policy for this example.
- `show.mjs`: Prints the requested sections.

## Details

A directory without its own document is covered by the closest documented ancestor.
